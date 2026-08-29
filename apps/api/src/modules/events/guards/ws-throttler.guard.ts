import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { WsException } from '@nestjs/websockets';

@Injectable()
export class WsThrottlerGuard extends ThrottlerGuard {
  protected getRequestResponse(context: ExecutionContext): { req: any; res: any } {
    const client = context.switchToWs().getClient();
    // Return an object that mimic req/res for the base guard
    // Add a mock header function to prevent errors from filters/interceptors
    return { 
      req: client, 
      res: { 
        header: () => {}, 
        ...client 
      } 
    };
  }

  protected async getTracker(req: any): Promise<string> {
    return req.handshake.address;
  }

  protected async throwThrottlerException(context: ExecutionContext): Promise<void> {
    throw new WsException('Rate limit exceeded');
  }
}
