import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { authInterceptor } from './auth.interceptor';
import { SessionStore } from './session-store';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let session: SessionStore;
  let api: ApiClient;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
    api = TestBed.inject(ApiClient);
  });

  afterEach(() => {
    http.verify();
    session.clear();
  });

  it('partage un seul rafraîchissement entre deux appels refusés', async () => {
    session.applyTokens(tokens('access-1', 'refresh-1'));
    session.clearAccessToken();

    const first = firstValueFrom(api.get('/biens'));
    const second = firstValueFrom(api.get('/sites'));

    const denied = http.match((req) => req.url.endsWith('/biens') || req.url.endsWith('/sites'));
    expect(denied).toHaveLength(2);
    for (const request of denied) {
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush(unauthorized(), { status: 401, statusText: 'Unauthorized' });
    }

    const refresh = http.expectOne('/api/v1/auth/refresh');
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-1' });
    refresh.flush(tokens('access-2', 'refresh-2'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const retried = http.match((req) => req.url.endsWith('/biens') || req.url.endsWith('/sites'));
    expect(retried).toHaveLength(2);
    for (const request of retried) {
      expect(request.request.headers.get('Authorization')).toBe('Bearer access-2');
      request.flush({ ok: true });
    }

    await Promise.all([first, second]);
    expect(session.accessToken()).toBe('access-2');
    expect(session.refreshToken()).toBe('refresh-2');
  });
});

function tokens(accessToken: string, refreshToken: string) {
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer' as const,
    expiresIn: 900,
    refreshExpiresIn: 604800,
    doitChangerMdp: false,
  };
}

function unauthorized() {
  return {
    message: 'Authentification requise.',
    details: { code: 'AUTHENTIFICATION_REQUISE' },
  };
}
