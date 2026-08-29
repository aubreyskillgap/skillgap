import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@Injectable()
export class WsJwtGuard implements CanActivate {
  private readonly logger = new Logger(WsJwtGuard.name);

  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const client: Socket = context.switchToWs().getClient<Socket>();
      const token = this.extractToken(client);

      if (!token) {
        throw new WsException('Unauthorized access');
      }

      const payload = await this.jwtService.verifyAsync(token);
      // Attach user to socket data for further use, ensuring 'id' is available
      client.data.user = { ...payload, id: payload.sub };

      return true;
    } catch (err) {
      this.logger.error(`Authentication failed: ${err.message}`);
      throw new WsException('Unauthorized access');
    }
  }

  private extractToken(client: Socket): string | null {
    // Check auth object (recommended for Socket.IO)
    const token = client.handshake.auth?.token;
    if (token) return token;

    // Fallback to query params
    return client.handshake.query?.token as string || null;
  }
}
