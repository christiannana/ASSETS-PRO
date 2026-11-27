import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { runWithRequestActor } from './request-actor';

interface RequestWithUser {
  user?: { userId?: string };
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}

/** Makes the caller, IP and user agent available to services inside the transaction. */
@Injectable()
export class RequestActorInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers['user-agent'];
    const actor = {
      userId: request.user?.userId ?? null,
      ip: request.ip ?? null,
      userAgent: Array.isArray(header) ? (header[0] ?? null) : (header ?? null),
    };
    return new Observable((subscriber) => {
      const subscription = runWithRequestActor(actor, () =>
        next.handle().subscribe(subscriber),
      );
      return () => subscription.unsubscribe();
    });
  }
}
