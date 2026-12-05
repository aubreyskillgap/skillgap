import type { JwtService } from '@nestjs/jwt';
import type { Socket } from 'socket.io';
import { EventsGateway } from './events.gateway';
import type { PresenceService } from './presence.service';
import type { RoomAuthzService } from './room-authz.service';

/**
 * CR-04 regression coverage (unit — no Redis, no Postgres): the gateway is
 * declared with a regex/dynamic namespace, so Nest resolves `this.server` to a
 * socket.io `ParentNamespace`. A ParentNamespace holds no live sockets directly
 * (they live under `children`), so `this.server.sockets` is ALWAYS an empty Map.
 * `validateTokens` must therefore iterate the gateway's explicit
 * connected-socket registry — not `(this.server as any).sockets` — otherwise it
 * returns early every tick and neither refreshes presence liveness (WR-07) nor
 * runs the periodic JWT-expiry disconnect.
 *
 * These tests pin that contract: the injected `server` deliberately exposes an
 * empty `.sockets` Map (exactly what the old implementation read), and we
 * assert the loop still observes the sockets registered via `handleConnection`.
 */

type FakeSocket = {
  id: string;
  handshake: { auth: Record<string, unknown>; query: Record<string, unknown> };
  data: { user?: { id?: string; sub?: string } };
  join: jest.Mock;
  disconnect: jest.Mock;
};

const makeSocket = (id: string, token: string | undefined): FakeSocket => ({
  id,
  handshake: { auth: token ? { token } : {}, query: {} },
  data: {},
  join: jest.fn(),
  disconnect: jest.fn(),
});

const buildGateway = () => {
  const presence = {
    markOnline: jest.fn().mockResolvedValue(undefined),
    markDbOnline: jest.fn().mockResolvedValue(false),
    markOffline: jest.fn().mockResolvedValue(false),
    refreshSockets: jest.fn().mockResolvedValue(undefined),
  };
  // token-a -> user "ua", token-b -> user "ub"; anything else rejects.
  const jwt = {
    verifyAsync: jest.fn((token: string) => {
      if (token === 'token-a') return Promise.resolve({ sub: 'ua' });
      if (token === 'token-b') return Promise.resolve({ sub: 'ub' });
      return Promise.reject(new Error('expired or invalid token'));
    }),
  };
  const gateway = new EventsGateway(
    presence as unknown as PresenceService,
    jwt as unknown as JwtService,
    {
      isConversationParticipant: jest.fn().mockResolvedValue(false),
      canJoinContestRoom: jest.fn().mockResolvedValue(false),
      canJoinDisputeRoom: jest.fn().mockResolvedValue(false),
    } as unknown as RoomAuthzService,
  );
  // Emulate the ParentNamespace Nest injects for a regex namespace: `.sockets`
  // is always empty. The old code read this object and no-op'd.
  (gateway as unknown as { server: { sockets: Map<string, unknown> } }).server = {
    sockets: new Map(),
  };
  return { gateway, presence, jwt };
};

const callValidateTokens = (gateway: EventsGateway): Promise<void> =>
  (gateway as unknown as { validateTokens(): Promise<void> }).validateTokens();

describe('EventsGateway token validation (CR-04)', () => {
  it('refreshes liveness for authenticated sockets despite the empty namespace socket map', async () => {
    const { gateway, presence } = buildGateway();
    const a = makeSocket('s1', 'token-a');
    const b = makeSocket('s2', 'token-b');

    await gateway.handleConnection(a as unknown as Socket);
    await gateway.handleConnection(b as unknown as Socket);
    await callValidateTokens(gateway);

    expect(presence.refreshSockets).toHaveBeenCalledTimes(1);
    expect(presence.refreshSockets).toHaveBeenCalledWith([
      { userId: 'ua', socketId: 's1' },
      { userId: 'ub', socketId: 's2' },
    ]);
  });

  it('does not refresh a socket that has already disconnected', async () => {
    const { gateway, presence } = buildGateway();
    const a = makeSocket('s1', 'token-a');

    await gateway.handleConnection(a as unknown as Socket);
    await gateway.handleDisconnect(a as unknown as Socket);
    await callValidateTokens(gateway);

    expect(presence.refreshSockets).not.toHaveBeenCalled();
  });

  it('disconnects a socket whose token no longer verifies and does not refresh it', async () => {
    const { gateway, presence, jwt } = buildGateway();
    const a = makeSocket('s1', 'token-a');

    await gateway.handleConnection(a as unknown as Socket);
    // Next validation tick sees the token as expired.
    jwt.verifyAsync.mockRejectedValueOnce(new Error('expired'));
    await callValidateTokens(gateway);

    expect(a.disconnect).toHaveBeenCalledTimes(1);
    expect(presence.refreshSockets).toHaveBeenCalledWith([]);
  });
});
