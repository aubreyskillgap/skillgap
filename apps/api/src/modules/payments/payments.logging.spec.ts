import { Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PaymentsService } from './payments.service';

/**
 * Phase 8 / SEC-04 (D-03) — the payments module must never write Paystack
 * account identifiers (account number, account name, bank name) to the logs.
 *
 * Two independent proofs:
 *  1. A runtime spy on `Logger.prototype` drives the four audited Paystack
 *     paths (createRecipient, listRecipients, initiateTransfer, handleWebhook)
 *     with a fixture carrying the sensitive fields and asserts none appears in
 *     any captured log call.
 *  2. Two static guards, run against the source tree: (a) no `console.*` call
 *     anywhere in the payments module — walked recursively, so a future file in
 *     a subdirectory cannot evade it (review finding 6) — and (b) no
 *     `this.logger.*(...)` call interpolates an account-field spelling, checked
 *     with a string-literal-aware comment pass (review finding 7: a naive `//`
 *     strip over-strips code after a URL string like `https://api.paystack.co`
 *     and fails OPEN).
 */

const FIXTURE_ACCOUNT_NUMBER = '0123456789';
const FIXTURE_ACCOUNT_NAME = 'Jane Doe';
const FIXTURE_BANK_NAME = 'Test Bank';
const SECRETS = [
  FIXTURE_ACCOUNT_NUMBER,
  FIXTURE_ACCOUNT_NAME,
  FIXTURE_BANK_NAME,
];

const DETAILS = {
  account_number: FIXTURE_ACCOUNT_NUMBER,
  account_name: FIXTURE_ACCOUNT_NAME,
  bank_name: FIXTURE_BANK_NAME,
};

const ACCOUNT_FIELD =
  /account_number|accountNumber|account_name|accountName|bank_name|bankName/;

function jsonResponse(payload: unknown) {
  return { ok: true, status: 200, json: async () => payload };
}

function buildService(): PaymentsService {
  const systemSettings = {
    getSettings: jest.fn(async () => ({
      paystackSecretKey: 'sk_test',
      paystackCallbackUrl: 'https://example.test/callback',
    })),
  };
  const prisma = {
    // handleWebhook resolves the transfer through `transaction.findFirst`; null
    // makes it return right after the reference-only log.
    transaction: { findFirst: jest.fn(async () => null) },
  };
  return new PaymentsService(
    { get: jest.fn(() => 'sk_test') } as never,
    prisma as never,
    { create: jest.fn() } as never,
    { queueMail: jest.fn() } as never,
    systemSettings as never,
  );
}

function installFetchMock() {
  const fetchMock = jest.fn(
    async (url: unknown, init?: { method?: string }) => {
      const target = String(url);
      const method = init?.method ?? 'GET';
      // The recipient endpoints (POST create / GET list) are matched before the
      // bare `/transfer` endpoint so no future URL ambiguity can shadow them.
      if (target.endsWith('/transferrecipient')) {
        return method === 'POST'
          ? jsonResponse({
              status: true,
              data: { recipient_code: 'RCP_1', details: { ...DETAILS } },
            })
          : jsonResponse({
              status: true,
              data: [{ recipient_code: 'RCP_1', details: { ...DETAILS } }],
            });
      }
      if (target.endsWith('/transfer')) {
        // The transfer_code is required or `initiatePaystackTransfer` throws
        // before its log line and the spy assertion becomes vacuous.
        return jsonResponse({
          status: true,
          data: { transfer_code: 'TRF_1', reference: 'TRF_1' },
        });
      }
      return jsonResponse({ status: true, data: {} });
    },
  );
  (global as unknown as { fetch: unknown }).fetch = fetchMock;
  return fetchMock;
}

/** Every non-spec TypeScript file under `dir`, including subdirectories. */
function walkNonSpecTsFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkNonSpecTsFiles(full));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.spec.ts')
    ) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Remove `//` and block comments without touching string contents, so a `//`
 * inside a URL string is never mistaken for a comment (review finding 7).
 */
function stripComments(source: string): string {
  let out = '';
  let state: 'code' | 'line' | 'block' | 'single' | 'double' | 'template' =
    'code';
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (state === 'code') {
      if (char === '/' && next === '/') {
        state = 'line';
        i++;
        continue;
      }
      if (char === '/' && next === '*') {
        state = 'block';
        i++;
        continue;
      }
      if (char === "'") state = 'single';
      else if (char === '"') state = 'double';
      else if (char === '`') state = 'template';
      out += char;
      continue;
    }
    if (state === 'line') {
      if (char === '\n') {
        state = 'code';
        out += char;
      }
      continue;
    }
    if (state === 'block') {
      if (char === '*' && next === '/') {
        state = 'code';
        i++;
      }
      continue;
    }
    // Inside a string literal: copy verbatim, honouring escapes.
    out += char;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (state === 'single' && char === "'") state = 'code';
    else if (state === 'double' && char === '"') state = 'code';
    else if (state === 'template' && char === '`') state = 'code';
  }
  return out;
}

/** The balanced-paren argument text of every `this.logger.*(...)` call. */
function loggerCallArgLists(code: string): string[] {
  const lists: string[] = [];
  const marker = /this\.logger\.(?:log|warn|error|debug|verbose)\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(code)) !== null) {
    const start = marker.lastIndex;
    let depth = 1;
    let index = start;
    let quote: string | null = null;
    let escaped = false;
    for (; index < code.length && depth > 0; index++) {
      const char = code[index];
      if (quote) {
        if (escaped) {
          escaped = false;
          continue;
        }
        if (char === '\\') {
          escaped = true;
          continue;
        }
        if (char === quote) quote = null;
        continue;
      }
      if (char === "'" || char === '"' || char === '`') quote = char;
      else if (char === '(') depth++;
      else if (char === ')') depth--;
    }
    lists.push(code.slice(start, index - 1));
  }
  return lists;
}

describe('Paystack payloads never reach the logs (SEC-04)', () => {
  const originalFetch = (global as unknown as { fetch: unknown }).fetch;

  afterEach(() => {
    (global as unknown as { fetch: unknown }).fetch = originalFetch;
  });

  it('createRecipient / listRecipients / initiateTransfer / handleWebhook never log account fields', async () => {
    const calls: unknown[][] = [];
    const spies = (['log', 'warn', 'error', 'debug', 'verbose'] as const).map(
      (method) =>
        jest
          .spyOn(Logger.prototype, method)
          .mockImplementation((...args: unknown[]) => {
            calls.push(args);
          }),
    );

    try {
      installFetchMock();
      const service = buildService();

      await service.createTransferRecipient({
        name: FIXTURE_ACCOUNT_NAME,
        account_number: FIXTURE_ACCOUNT_NUMBER,
        account_name: FIXTURE_ACCOUNT_NAME,
        bank_name: FIXTURE_BANK_NAME,
        bank_code: '058',
      });

      await service.getTransferRecipients('u1', true);

      // `initiatePaystackTransfer` is `private` (payments.service.ts:452), so
      // drive it through an explicit cast; an external typed call would fail to
      // compile under ts-jest before any assertion runs (review finding 1).
      await (
        service as unknown as {
          initiatePaystackTransfer: (params: {
            recipientCode: string;
            netKobo: number;
          }) => Promise<unknown>;
        }
      ).initiatePaystackTransfer({ recipientCode: 'RCP_1', netKobo: 100000 });

      await service.handleWebhook({
        event: 'transfer.success',
        data: {
          transfer_code: 'TRF_1',
          reference: 'TRF_1',
          ...DETAILS,
        },
      });
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }

    // Non-vacuous: the audited paths actually emitted log calls.
    expect(calls.length).toBeGreaterThan(0);

    const logged = JSON.stringify(calls);
    for (const secret of SECRETS) {
      expect(logged).not.toContain(secret);
    }
  });

  it('the payments module has no console.* call (recursively, non-spec files)', () => {
    const files = walkNonSpecTsFiles(__dirname);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source).not.toMatch(/console\.(log|error|warn|debug|info)/);
    }
  });

  it('no this.logger.* call interpolates an account field (string-literal-aware)', () => {
    const source = fs.readFileSync(
      path.join(__dirname, 'payments.service.ts'),
      'utf8',
    );
    const code = stripComments(source);
    for (const argList of loggerCallArgLists(code)) {
      expect(argList).not.toMatch(ACCOUNT_FIELD);
    }
  });
});
