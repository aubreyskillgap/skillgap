import { Catch, ArgumentsHost, ExceptionFilter, Logger } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@Catch()
export class WsExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(WsExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();
    const error = exception instanceof WsException ? exception.getError() : exception.message;

    this.logger.error(`WS Error: ${JSON.stringify(error)}`);

    client.emit('error', {
      status: 'error',
      message: typeof error === 'string' ? error : (error as any)?.message || 'Internal server error',
    });
  }
}
