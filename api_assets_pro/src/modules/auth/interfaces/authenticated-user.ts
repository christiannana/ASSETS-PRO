import { AuthorizationContext } from '../authorization/authorization.service';

/** `request.user` once the JWT guard has accepted the access token. */
export interface AuthenticatedUser extends AuthorizationContext {
  /** Refresh token row the access token belongs to. */
  sessionId: string;
}
