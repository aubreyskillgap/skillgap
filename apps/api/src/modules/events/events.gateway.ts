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
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';

@UseFilters(new WsExceptionFilter())
@UseGuards(WsJwtGuard, WsThrottlerGuard)
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: /^\/(contests|notifications|disputes)$/,
  transports: ['websocket'],
  pingInterval: 25000,
  pingTimeout: 20000,
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(EventsGateway.name);
  private validationInterval: NodeJS.Timeout;

  constructor(
    private readonly presenceService: PresenceService,
    private readonly jwtService: JwtService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('WebSocket Gateway initialized');
    
    // Periodically validate all connected socket tokens (every 5 minutes)
    this.validationInterval = setInterval(() => {
      this.validateTokens();
    }, 5 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.validationInterval) {
      clearInterval(this.validationInterval);
    }
  }

  private async validateTokens() {
    // When using dynamic namespaces (regex), this.server is a ParentNamespace.
    // fetchSockets() is not supported on ParentNamespace, so we iterate through the 'sockets' Map.
    const socketsMap = (this.server as any).sockets;
    if (!socketsMap || !(socketsMap instanceof Map)) return;

    const sockets = Array.from(socketsMap.values()) as Socket[];
    if (sockets.length === 0) return;

    this.logger.log(`Performing periodic validation for ${sockets.length} sockets...`);

    for (const socket of sockets) {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        this.logger.warn(`Disconnecting socket ${socket.id} - No token found during periodic check`);
        socket.disconnect();
        continue;
      }

      try {
        await this.jwtService.verifyAsync(token);
      } catch (err) {
        this.logger.warn(`Disconnecting socket ${socket.id} - Token expired or invalid: ${err.message}`);
        socket.disconnect();
      }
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

    const user = client.data.user;
    const userId = user.id || user.sub;
    await this.presenceService.markOnline(userId, client.id);
    
    // Join user's personal room for direct notifications
    client.join(`user:${userId}`);
    
    this.logger.log(`User ${userId} connected (${client.id})`);
    
    // Broadcast presence update (optimized)
    this.server.to('presence:subscribers').emit('presence:update', { userId, status: 'online' });
  }

  async handleDisconnect(client: Socket) {
    const user = client.data.user;
    if (user) {
      const userId = user.id || user.sub;
      const fullyOffline = await this.presenceService.markOffline(userId, client.id);
      
      this.logger.log(`User ${userId} disconnected socket ${client.id} (Fully offline: ${fullyOffline})`);
      
      if (fullyOffline) {
        this.server.to('presence:subscribers').emit('presence:update', { userId, status: 'offline' });
      }
    }
  }

  @SubscribeMessage('presence:subscribe')
  handlePresenceSubscribe(client: Socket) {
    client.join('presence:subscribers');
    this.logger.log(`Socket ${client.id} subscribed to presence updates`);
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('join')
  async handleJoin(client: Socket, payload: { contestId?: string; disputeId?: string }) {
    if (payload.contestId) {
      // In a real scenario, we'd validate participant status here
      client.join(`contest:${payload.contestId}`);
      this.logger.log(`Socket ${client.id} joined contest room ${payload.contestId}`);
    }
    if (payload.disputeId) {
      client.join(`dispute:${payload.disputeId}`);
      this.logger.log(`Socket ${client.id} joined dispute room ${payload.disputeId}`);
    }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('leave')
  handleLeave(client: Socket, payload: { contestId?: string; disputeId?: string }) {
    if (payload.contestId) {
      client.leave(`contest:${payload.contestId}`);
    }
    if (payload.disputeId) {
      client.leave(`dispute:${payload.disputeId}`);
    }
  }

  @Throttle({ default: { limit: 5, ttl: 5000 } })
  @SubscribeMessage('chat:typing')
  handleTyping(client: Socket, payload: { contestId: string }) {
    const user = client.data.user;
    client.broadcast.to(`contest:${payload.contestId}`).emit('chat:userTyping', {
      userId: user.id,
      username: user.username,
      roles: user.roles || [],
    });
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('chat:stopTyping')
  handleStopTyping(client: Socket, payload: { contestId: string }) {
    const user = client.data.user;
    client.broadcast.to(`contest:${payload.contestId}`).emit('chat:userStopTyping', {
      userId: user.id,
    });
  }
  
  @Throttle({ default: { limit: 5, ttl: 5000 } })
  @SubscribeMessage('dispute:typing')
  handleDisputeTyping(client: Socket, payload: { disputeId: string }) {
    const user = client.data.user;
    client.broadcast.to(`dispute:${payload.disputeId}`).emit('dispute:userTyping', {
      userId: user.id,
      username: user.username,
      roles: user.roles || [],
    });
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('dispute:stopTyping')
  handleDisputeStopTyping(client: Socket, payload: { disputeId: string }) {
    const user = client.data.user;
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

  emitToDispute(disputeId: string, event: string, data: any) {
    this.server.to(`dispute:${disputeId}`).emit(event, data);
  }

  broadcastToContest(senderId: string, contestId: string, event: string, data: any) {
    // senderId can be used if we want to exclude the sender, 
    // but typically Socket.IO handles this if you use the sender's socket to broadcast
    this.server.to(`contest:${contestId}`).emit(event, data);
  }
}
