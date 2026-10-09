import AsyncStorage from "@react-native-async-storage/async-storage";
import { Chat } from "./chat";
import { Logger } from "./logger";

const KEY = "skill_gap_chat_outbox_v1";

export interface OutboxItem {
  tempId: string;
  recipientId: string;
  conversationId?: string;
  body: string;
  createdAt: number;
  failed?: boolean;
  failedNonRetryable?: boolean;
}

export type FlushClass = "retryable" | "pending" | "non-retryable";

/**
 * Classify a send failure for the outbox (D-22, review MEDIUM).
 * - `retryable` (5xx / 429): stop the loop, mark the head item failed-retryable.
 * - `pending` (no `status` — network/offline): stop, leave the head pending.
 * - `non-retryable` (any other 4xx, e.g. 403 blocked / 400): stop, mark failed.
 */
export function classifyError(err: unknown): FlushClass {
  const status = (err as { status?: number } | null)?.status;
  if (typeof status !== "number") return "pending";
  if (status >= 500 || status === 429) return "retryable";
  return "non-retryable";
}

// A module-level promise chain serializes every store mutation so concurrent
// enqueues/flushes cannot corrupt the persisted list.
let chain: Promise<unknown> = Promise.resolve();
function serialize<T>(op: () => Promise<T>): Promise<T> {
  const result = chain.then(op, op);
  chain = result.catch(() => undefined);
  return result;
}

async function read(): Promise<OutboxItem[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboxItem[]) : [];
  } catch (e) {
    Logger.error("Failed to read chat outbox", e);
    return [];
  }
}

async function write(items: OutboxItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(items));
  } catch (e) {
    Logger.error("Failed to write chat outbox", e);
  }
}

/**
 * Durable, in-order offline outbox for chat messages. Survives an app
 * kill/restart; flushes IN ORDER, stopping at the first failure so no message
 * is skipped or reordered; sends `clientId = tempId` for server-side
 * exactly-once idempotency.
 */
export class ChatOutbox {
  static enqueue = (item: OutboxItem): Promise<void> =>
    serialize(async () => {
      const items = await read();
      items.push(item);
      await write(items);
    });

  static list = (): Promise<OutboxItem[]> => read();

  static remove = (tempId: string): Promise<void> =>
    serialize(async () => {
      const items = await read();
      await write(items.filter((i) => i.tempId !== tempId));
    });

  static flush = (
    handlers?: {
      onSent?: (item: OutboxItem, message: unknown) => void;
      onRateLimited?: () => void;
    },
  ): Promise<OutboxItem[]> =>
    serialize(async () => {
      const items = await read();
      let remaining = [...items];

      for (const item of items) {
        // A message that already failed non-retryably (403 blocked / 404 / 400)
        // must not re-wedge the queue: skip it and keep draining later items.
        if (item.failedNonRetryable) continue;
        try {
          let conversationId = item.conversationId;
          if (!conversationId) {
            const conversation = await Chat.findOrCreateConversation(
              item.recipientId,
            );
            conversationId = conversation.id;
          }
          const message = await Chat.sendMessage(
            conversationId,
            item.body,
            item.tempId,
          );
          remaining = remaining.filter((i) => i.tempId !== item.tempId);
          await write(remaining);
          handlers?.onSent?.({ ...item, conversationId }, message);
        } catch (err) {
          const cls = classifyError(err);
          if (cls === "pending") {
            // Offline / unknown: leave the head pending, stop the loop.
            await write(remaining);
          } else {
            if (cls === "retryable" && (err as { status?: number }).status === 429) {
              handlers?.onRateLimited?.();
            }
            await write(
              remaining.map((i) =>
                i.tempId === item.tempId
                  ? {
                      ...i,
                      failed: true,
                      failedNonRetryable: cls === "non-retryable",
                    }
                  : i,
              ),
            );
          }
          // STOP in all failure cases (order preserved).
          break;
        }
      }

      return remaining;
    });
}
