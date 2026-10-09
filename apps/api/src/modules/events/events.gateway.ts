import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Logger, UseFilters, UseGuards, OnModuleDestroy } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { WsThrottlerGuard } from './guards/ws-throttler.guard';
import { WsExceptionFilter } from './filters/ws-exception.filter';
import { PresenceService } from './presence.service';
import { RoomAuthzService } from './room-authz.service';
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';

@UseFilters(new WsExceptionFilter())
@UseGuards(WsJwtGuard, WsThrottlerGuard)
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: /^\/(contests|notifications|disputes|chat)$/,
  transports: ['websocket'],
  pingInterval: 25000,
  pingTimeout: 20000,
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(EventsGateway.name);
  private validationInterval: NodeJS.Timeout;
  private sweepInterval: NodeJS.Timeout;

  /**
   * CR-04: the gateway uses a regex/dynamic namespace, so Nest resolves
   * `this.server` to a socket.io `ParentNamespace`. A ParentNamespace holds no
   * live sockets directly — they live under its `children` — so
   * `this.server.sockets` is always an empty Map. Track authenticated sockets
   * explicitly instead: independent of the ParentNamespace internals, it gives
   * `validateTokens` the real live set for the WR-07 liveness refresh and the
   * periodic JWT-expiry disconnect control.
   */
  private readonly connectedSockets = new Map<string, Socket>();

  constructor(
    private readonly presenceService: PresenceService,
    private readonly jwtService: JwtService,
    private readonly roomAuthz: RoomAuthzService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('WebSocket Gateway initialized');
    
    // Periodically validate all connected socket tokens (every 5 minutes).
    // WR-01: a rejected tick must never become an unhandled rejection — the
    // repo has no `process.on('unhandledRejection')`, so Node would terminate
    // the process on a Redis blip. Guard the fire-and-forget tick.
    this.validationInterval = setInterval(() => {
      void this.validateTokens().catch((err) =>
        this.logger.warn(`Token validation failed: ${(err as Error)?.message ?? err}`),
      );
    }, 5 * 60 * 1000);

    // D-09/D-10: the gateway owns the presence sweeper timer and broadcast; the
    // service owns the state. Every 30s, reconcile heartbeat-managed sessions
    // whose lease has lapsed back offline (USERS-02 backstop). No second
    // ScheduleModule.forRoot() is introduced.
    this.sweepInterval = setInterval(() => {
      void this.sweepPresence();
    }, 30_000);
  }

  private async sweepPresence() {
    try {
      const dead = await this.presenceService.sweepExpired();
      for (const id of dead) {
        this.server.to('presence:subscribers').emit('presence:update', { userId: id, status: 'offline' });
      }
    } catch (err) {
      // A Redis blip must never become an unhandled rejection on the timer.
      this.logger.warn(`Presence sweep failed: ${(err as Error)?.message ?? err}`);
    }
  }

  onModuleDestroy() {
    if (this.validationInterval) {
      clearInterval(this.validationInterval);
    }
    if (this.sweepInterval) {
      clearInterval(this.sweepInterval);
    }
  }

  private async validateTokens() {
    // CR-04: iterate the explicit connected-socket registry, NOT
    // `(this.server as any).sockets`. With a regex namespace `this.server` is a
    // ParentNamespace whose `.sockets` Map is always empty, so the previous
    // implementation returned early on every tick and neither refreshed
    // presence liveness (WR-07) nor disconnected expired-token sockets.
    const sockets = Array.from(this.connectedSockets.values());
    if (sockets.length === 0) return;

    this.logger.log(`Performing periodic validation for ${sockets.length} sockets...`);

    // WR-07: a socket that passes verification is genuinely connected. Refresh
    // its presence liveness timestamp so a legacy (non-heartbeating) client is
    // never demoted by the liveness window while it stays connected, and only
    // crash residue ages out.
    const verified: Array<{ userId: string; socketId: string }> = [];

    for (const socket of sockets) {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        this.logger.warn(`Disconnecting socket ${socket.id} - No token found during periodic check`);
        socket.disconnect();
        continue;
      }

      try {
        await this.jwtService.verifyAsync(token);
        const socketData = socket.data as {
          user?: { id?: string; sub?: string };
        };
        const userId = socketData.user?.id ?? socketData.user?.sub;
        if (userId) {
          verified.push({ userId, socketId: socket.id });
        }
      } catch (err) {
        this.logger.warn(`Disconnecting socket ${socket.id} - Token expired or invalid: ${err.message}`);
        socket.disconnect();
      }
    }

    // WR-01: refreshSockets does a Redis `pipeline.exec()`; a Redis blip on
    // the 5-minute tick must not reject out of `validateTokens`. Mirror the
    // `sweepPresence` guard so the failure is logged, not fatal.
    try {
      await this.presenceService.refreshSockets(verified);
    } catch (err) {
      this.logger.warn(`Presence liveness refresh failed: ${(err as Error)?.message ?? err}`);
    }
  }

  @UseGuards(WsJwtGuard)
  async handleConnection(client: Socket) {
    try {
      // Manually verify token for handleConnection as @UseGuards is finicky on lifecycle hooks
      const token = client.handshake.auth?.token || client.handshake.query?.token;
      if (!token) {
        throw new Error('No authentication token provided');
      }
      
      const payload = await this.jwtService.verifyAsync(token);
      // Map 'sub' to 'id' for consistency with gateway and other services
      client.data.user = { ...payload, id: payload.sub };
      this.logger.debug(`Socket ${client.id} authenticated for user ${payload.sub}`);
    } catch (err) {
      this.logger.warn(`Unauthorized connection attempt from socket ${client.id}: ${err.message}`);
      client.disconnect();
      return;
    }

    // CR-04: track the authenticated socket so the periodic token-validation
    // loop (and the WR-07 liveness refresh it drives) operates over real live
    // sockets rather than the always-empty ParentNamespace `.sockets` Map.
    this.connectedSockets.set(client.id, client);

    const user = client.data.user;
    const userId = user.id || user.sub;
    // WR-01: Nest invokes handleConnection without awaiting it, so a rejected
    // presence write would be an unhandled rejection. Guard each Redis-backed
    // await; a blip must degrade presence, not crash the process.
    try {
      await this.presenceService.markOnline(userId, client.id);
    } catch (err) {
      this.logger.warn(`Failed to mark user ${userId} online: ${(err as Error)?.message ?? err}`);
    }

    // Join user's personal room for direct notifications
    client.join(`user:${userId}`);

    this.logger.log(`User ${userId} connected (${client.id})`);

    // Connect is the primary online signal. Broadcast (and project to the DB)
    // only on a real false->true transition, so an already-online reconnect
    // does not re-broadcast (transition-only, review LOW).
    try {
      const transitioned = await this.presenceService.markDbOnline(userId);
      if (transitioned) {
        this.server.to('presence:subscribers').emit('presence:update', { userId, status: 'online' });
      }
    } catch (err) {
      this.logger.warn(`Failed to project user ${userId} online: ${(err as Error)?.message ?? err}`);
    }
  }

  async handleDisconnect(client: Socket) {
    // CR-04: drop from the registry first so a closed socket is never treated
    // as live by the periodic validation loop.
    this.connectedSockets.delete(client.id);
    const user = client.data.user;
    if (user) {
      const userId = user.id || user.sub;
      // WR-01: handleDisconnect is fire-and-forget from Nest's perspective. If
      // the Redis-backed offline transition rejects, log and stay conservative
      // (treat as not-fully-offline) rather than crash on an unhandled
      // rejection.
      let fullyOffline = false;
      try {
        fullyOffline = await this.presenceService.markOffline(userId, client.id);
      } catch (err) {
        this.logger.warn(`Failed to mark user ${userId} offline: ${(err as Error)?.message ?? err}`);
      }
      
      this.logger.log(`User ${userId} disconnected socket ${client.id} (Fully offline: ${fullyOffline})`);
      
      if (fullyOffline) {
        this.server.to('presence:subscribers').emit('presence:update', { userId, status: 'offline' });
      }
    }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('presence:heartbeat')
  async handleHeartbeat(client: Socket) {
    const user = client.data.user;
    if (!user) return;
    // Identity comes ONLY from the authenticated socket JWT — never the payload
    // (T-03-03 spoofing mitigation).
    const userId = user.id || user.sub;

    // touch() refreshes the user-level lease and records this socket as
    // heartbeat-managed, returning true only on a first-time lease transition.
    const isNewLease = await this.presenceService.touch(userId, client.id);
    if (isNewLease) {
      const transitioned = await this.presenceService.markDbOnline(userId);
      if (transitioned) {
        this.server.to('presence:subscribers').emit('presence:update', { userId, status: 'online' });
      }
    }
  }

  @SubscribeMessage('presence:subscribe')
  handlePresenceSubscribe(client: Socket) {
    client.join('presence:subscribers');
    this.logger.log(`Socket ${client.id} subscribed to presence updates`);
    // Ack so a subscriber can deterministically await room membership before a
    // subject socket connects (review cycle-6 LOW).
    return { subscribed: true };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('join')
  async handleJoin(
    client: Socket,
    payload: { contestId?: string; disputeId?: string; conversationId?: string },
  ) {
    // SEC-02 / D-09: identity comes ONLY from the authenticated socket JWT
    // (`client.data.user`, set by WsJwtGuard/handleConnection) — never the
    // payload. A refused join is an ack return; the handler never throws or
    // disconnects, so one bad join cannot break presence or shipped clients
    // that emit `join` with no ack.
    const user = client.data.user;
    const userId = user?.id ?? user?.sub;
    if (!userId) {
      return { joined: false, error: 'Forbidden' };
    }

    if (payload?.conversationId) {
      const allowed = await this.roomAuthz.isConversationParticipant(
        payload.conversationId,
        userId,
      );
      if (!allowed) {
        this.logger.warn(
          `Socket ${client.id} refused conversation room ${payload.conversationId}`,
        );
        return { joined: false, error: 'Forbidden' };
      }
      await client.join(`conversation:${payload.conversationId}`);
      this.logger.log(
        `Socket ${client.id} joined conversation room ${payload.conversationId}`,
      );
      return { joined: true };
    }

    if (payload?.contestId) {
      const allowed = await this.roomAuthz.canJoinContestRoom(
        payload.contestId,
        userId,
      );
      if (!allowed) {
        this.logger.warn(
          `Socket ${client.id} refused contest room ${payload.contestId}`,
        );
        return { joined: false, error: 'Forbidden' };
      }
      await client.join(`contest:${payload.contestId}`);
      this.logger.log(`Socket ${client.id} joined contest room ${payload.contestId}`);
      return { joined: true };
    }

    if (payload?.disputeId) {
      const allowed = await this.roomAuthz.canJoinDisputeRoom(
        payload.disputeId,
        userId,
      );
      if (!allowed) {
        this.logger.warn(
          `Socket ${client.id} refused dispute room ${payload.disputeId}`,
        );
        return { joined: false, error: 'Forbidden' };
      }
      await client.join(`dispute:${payload.disputeId}`);
      this.logger.log(`Socket ${client.id} joined dispute room ${payload.disputeId}`);
      return { joined: true };
    }

    return { joined: false, error: 'BadRequest' };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('leave')
  handleLeave(
    client: Socket,
    payload: { contestId?: string; disputeId?: string; conversationId?: string },
  ) {
    if (payload.conversationId) {
      client.leave(`conversation:${payload.conversationId}`);
    }
    if (payload.contestId) {
      client.leave(`contest:${payload.contestId}`);
    }
    if (payload.disputeId) {
      client.leave(`dispute:${payload.disputeId}`);
    }
  }

  @Throttle({ default: { limit: 5, ttl: 5000 } })
  @SubscribeMessage('chat:typing')
  async handleTyping(client: Socket, payload: { contestId: string }) {
    const user = client.data.user;
    const userId = user?.id ?? user?.sub;
    if (!userId) return;
    const allowed = await this.roomAuthz.canJoinContestRoom(
      payload.contestId,
      userId,
    );
    if (!allowed) return;
    client.broadcast.to(`contest:${payload.contestId}`).emit('chat:userTyping', {
      userId: user.id,
      username: user.username,
      roles: user.roles || [],
    });
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('chat:stopTyping')
  async handleStopTyping(client: Socket, payload: { contestId: string }) {
    const user = client.data.user;
    const userId = user?.id ?? user?.sub;
    if (!userId) return;
    const allowed = await this.roomAuthz.canJoinContestRoom(
      payload.contestId,
      userId,
    );
    if (!allowed) return;
    client.broadcast.to(`contest:${payload.contestId}`).emit('chat:userStopTyping', {
      userId: user.id,
    });
  }
  
  @Throttle({ default: { limit: 5, ttl: 5000 } })
  @SubscribeMessage('dispute:typing')
  async handleDisputeTyping(client: Socket, payload: { disputeId: string }) {
    const user = client.data.user;
    const userId = user?.id ?? user?.sub;
    if (!userId) return;
    const allowed = await this.roomAuthz.canJoinDisputeRoom(
      payload.disputeId,
      userId,
    );
    if (!allowed) return;
    client.broadcast.to(`dispute:${payload.disputeId}`).emit('dispute:userTyping', {
      userId: user.id,
      username: user.username,
      roles: user.roles || [],
    });
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('dispute:stopTyping')
  async handleDisputeStopTyping(client: Socket, payload: { disputeId: string }) {
    const user = client.data.user;
    const userId = user?.id ?? user?.sub;
    if (!userId) return;
    const allowed = await this.roomAuthz.canJoinDisputeRoom(
      payload.disputeId,
      userId,
    );
    if (!allowed) return;
    client.broadcast.to(`dispute:${payload.disputeId}`).emit('dispute:userStopTyping', {
      userId: user.id,
    });
  }

  // Helper methods to be used by other services
  emitToContest(contestId: string, event: string, data: any) {
    this.server.to(`contest:${contestId}`).emit(event, data);
  }

  emitToUser(userId: string, event: string, data: any) {
    this.server.to(`user:${userId}`).emit(event, data);
  }

  /**
   * SEC-02 / D-07: broadcast to a private `conversation:<id>` room. Room
   * prefixes stay globally distinct (`conversation:` vs `contest:`/`dispute:`
   * /`user:`) so a ParentNamespace cannot leak a message across namespaces
   * (RESEARCH Pitfall 1 / CR-04).
   */
  emitToConversation(conversationId: string, event: string, data: any) {
    this.server.to(`conversation:${conversationId}`).emit(event, data);
  }

  emitToDispute(disputeId: string, event: string, data: any) {
    this.server.to(`dispute:${disputeId}`).emit(event, data);
  }

  broadcastToContest(senderId: string, contestId: string, event: string, data: any) {
    // senderId can be used if we want to exclude the sender, 
    // but typically Socket.IO handles this if you use the sender's socket to broadcast
    this.server.to(`contest:${contestId}`).emit(event, data);
  }
}
