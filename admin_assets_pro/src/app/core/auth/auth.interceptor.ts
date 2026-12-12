import { HttpBackend, HttpClient, HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { apiBase } from '../api/api-base';
import { readCode, toApiError } from '../api/api-error';
import { AuthTokens } from '../api/models/auth';
import { SessionStore } from './session-store';

const RETRIED = new HttpContextToken<boolean>(() => false);
const REFRESHABLE = new Set(['AUTHENTIFICATION_REQUISE', 'JETON_INVALIDE', 'SESSION_INVALIDE']);

let refreshInFlight: Promise<boolean> | null = null;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const backend = inject(HttpBackend);

  if (isAuthEntry(req.url)) {
    return next(req).pipe(catchError((error: unknown) => throwError(() => toApiError(error))));
  }

  const token = session.accessToken();
  const outgoing = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || req.context.get(RETRIED)) {
        return throwError(() => toApiError(error));
      }
      if (!REFRESHABLE.has(readCode(errorBody(error)) ?? '')) {
        return throwError(() => toApiError(error));
      }
      return from(refreshOnce(session, backend)).pipe(
        switchMap((renewed) => {
          if (!renewed) {
            session.clear();
            if (!router.url.startsWith('/connexion')) {
              void router.navigate(['/connexion']);
            }
            return throwError(() => toApiError(error));
          }
          const renewedToken = session.accessToken();
          const retry = req.clone({
            setHeaders: { Authorization: `Bearer ${renewedToken ?? ''}` },
            context: req.context.set(RETRIED, true),
          });
          return next(retry);
        }),
      );
    }),
  );
};

function refreshOnce(session: SessionStore, backend: HttpBackend): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh(session, backend).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function performRefresh(session: SessionStore, backend: HttpBackend): Promise<boolean> {
  const refreshToken = session.refreshToken();
  if (!refreshToken) {
    return false;
  }
  const http = new HttpClient(backend);
  try {
    const tokens = await new Promise<AuthTokens>((resolve, reject) => {
      http.post<AuthTokens>(`${apiBase}/auth/refresh`, { refreshToken }).subscribe({
        next: resolve,
        error: reject,
      });
    });
    session.applyTokens(tokens);
    return true;
  } catch {
    return false;
  }
}

function isAuthEntry(url: string): boolean {
  return ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password'].some(
    (path) => url.includes(path),
  );
}

function errorBody(error: HttpErrorResponse): unknown {
  return isRecord(error.error) ? error.error['details'] : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
