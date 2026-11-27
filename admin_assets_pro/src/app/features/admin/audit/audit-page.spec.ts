import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { SessionStore } from '../../../core/auth/session-store';
import { entryFixture, pageFixture, profile } from './audit-fixtures';
import { AuditPage } from './audit-page';

const LIST = '/api/v1/audit/biens';
const READER = ['audit:read', 'biens:read', 'users:read'];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('AuditPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AuditPage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.match(() => true).forEach((request) => request.flush({ data: [], meta: emptyMeta() }));
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  async function render(permissions: string[], data = pageFixture()): Promise<AuditPage> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    fixture = TestBed.createComponent(AuditPage);
    fixture.detectChanges();
    await tick();
    http
      .match((req) => req.url.endsWith('/users'))
      .forEach((request) => {
        request.flush({ data: [{ id: 'u2', nom: 'Mballa', prenom: 'Awa' }], meta: emptyMeta() });
      });
    http.expectOne((req) => req.url === LIST).flush(data);
    await tick();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const compact = () => (root().textContent ?? '').replace(/\s+/g, '');

  it('affiche le journal en lecture seule, avec un lien vers la fiche', async () => {
    await render(READER);
    const text = compact();
    expect(text).toContain('Modification');
    expect(text).toContain('AwaMballa');
    expect(text).toContain('Statut:EN_STOCK→EN_SERVICE');
    const link = root().querySelector('a.code') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/biens/b1');
    expect(root().querySelector('app-page-header button')).toBeNull();
  });

  it('filtre par action sans bouton d’écriture', async () => {
    const page = await render(READER);
    page['filters'].set({ action: 'SORTIE' });
    page['pageIndex'].set(0);
    fixture.detectChanges();
    await tick();
    const req = http.expectOne(
      (request) => request.url === LIST && request.params.get('action') === 'SORTIE',
    );
    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.params.has('sort')).toBe(false);
    req.flush(pageFixture([entryFixture({ action: 'SORTIE' })]));
    await tick();
    fixture.detectChanges();
    expect(compact()).toContain('Sortie');
  });

  it('masque le choix d’utilisateur sans users:read', async () => {
    await render(['audit:read', 'biens:read']);
    const labels = [...root().querySelectorAll('mat-label')].map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).not.toContain('Utilisateur');
    expect(labels).toContain('Action');
  });

  it('montre l’état vide', async () => {
    await render(READER, pageFixture([]));
    expect(compact()).toContain('Aucuneentréenecorrespondàcesfiltres');
  });
});

function emptyMeta() {
  return { total: 0, page: 1, limit: 100, totalPages: 0 };
}
