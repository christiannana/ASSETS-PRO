import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Me } from '../api/models/auth';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';
import { SessionStore } from './session-store';
import { SiteContext } from './site-context';

function me(tous: boolean, sites: { id: string; code: string; nom: string }[]): Me {
  return {
    id: 'u1',
    matricule: null,
    nom: 'Nana',
    prenom: 'Christian',
    email: 'c@example.test',
    telephone: null,
    serviceId: null,
    actif: true,
    doitChangerMdp: false,
    derniereConnexion: null,
    roles: [{ id: 'r1', code: 'ADMIN', libelle: 'Administrateur' }],
    permissions: ['biens:read'],
    sitesAccessibles: { tous, sites },
  };
}

describe('restauration de session', () => {
  let http: HttpTestingController;
  let session: SessionStore;

  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem('assets-pro.refresh', 'refresh-1');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
  });

  afterEach(() => {
    http.verify();
    session.clear();
  });

  it('recharge le profil après un rafraîchissement de page', async () => {
    const restoring = TestBed.inject(AuthService).restore();
    const first = http.expectOne('/api/v1/auth/me');
    expect(first.request.headers.has('Authorization')).toBe(false);
    first.flush(
      { statusCode: 401, message: 'Jeton invalide.', details: { code: 'AUTHENTIFICATION_REQUISE' } },
      { status: 401, statusText: 'Unauthorized' },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/auth/refresh').flush({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      tokenType: 'Bearer',
      expiresIn: 900,
      refreshExpiresIn: 3600,
      doitChangerMdp: false,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const retry = http.expectOne('/api/v1/auth/me');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer access-2');
    retry.flush(me(true, []));
    await restoring;

    expect(session.has('biens:read')).toBe(true);
    expect(session.me()?.prenom).toBe('Christian');
  });

  it("ne fait aucun appel sans refresh token", async () => {
    session.clear();
    await TestBed.inject(AuthService).restore();
    http.expectNone('/api/v1/auth/me');
  });

  it('laisse le démarrage aller au bout si l\'API est injoignable', async () => {
    const restoring = TestBed.inject(AuthService).restore();
    http.expectOne('/api/v1/auth/me').error(new ProgressEvent('error'));
    await expect(restoring).resolves.toBeUndefined();
    expect(session.authenticated()).toBe(true);
  });
});

describe('SiteContext', () => {
  const sites = [
    { id: 's1', code: 'S1', nom: 'Douala' },
    { id: 's2', code: 'S2', nom: 'Yaoundé' },
  ];

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('propose un choix quand il y a plusieurs sites, sans filtre par défaut', () => {
    TestBed.inject(SessionStore).setMe(me(false, sites));
    const context = TestBed.inject(SiteContext);
    expect(context.multiple()).toBe(true);
    expect(context.siteId()).toBeNull();
    context.select('s2');
    expect(context.siteId()).toBe('s2');
    context.select('inconnu');
    expect(context.siteId()).toBeNull();
  });

  it('affiche un site unique en texte', () => {
    TestBed.inject(SessionStore).setMe(me(false, [sites[0]]));
    const context = TestBed.inject(SiteContext);
    expect(context.multiple()).toBe(false);
    expect(context.single()?.nom).toBe('Douala');
  });

  it("ne montre aucun sélecteur avec l'accès à tous les sites", () => {
    TestBed.inject(SessionStore).setMe(me(true, []));
    const context = TestBed.inject(SiteContext);
    expect(context.multiple()).toBe(false);
    expect(context.single()).toBeNull();
  });
});
