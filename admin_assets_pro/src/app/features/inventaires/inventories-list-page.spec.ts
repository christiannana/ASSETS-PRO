import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { InventoryEntry } from '../../core/api/models/inventories';
import { Me } from '../../core/api/models/auth';
import { SessionStore } from '../../core/auth/session-store';
import { InventoriesListPage } from './inventories-list-page';

function profile(permissions: string[]): Me {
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
    roles: [],
    permissions,
    sitesAccessibles: { tous: true, sites: [] },
  };
}

function entry(patch: Partial<InventoryEntry> = {}): InventoryEntry {
  return {
    id: 'i1',
    bienId: 'b1',
    codeBien: 'INF-SIEGE-2026-0001',
    designation: 'Portable Dell',
    etatConstate: 'BON',
    emplacementConstateId: 'e1',
    commentaire: 'Vu sur le bureau',
    photoDocumentId: 'd1',
    constateLe: '2026-06-02T09:30:00.000Z',
    utilisateurId: 'u2',
    utilisateurNom: 'Mballa',
    utilisateurPrenom: 'Aline',
    ...patch,
  };
}

describe('InventoriesListPage', () => {
  let http: HttpTestingController;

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
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  async function render(permissions: string[], rows: InventoryEntry[]): Promise<HTMLElement> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture = TestBed.createComponent(InventoriesListPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne((req) => req.url === '/api/v1/inventaires');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.has('sort')).toBe(false);
    request.flush({ data: rows, meta: { total: rows.length, page: 1, limit: 20, totalPages: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const pending of http.match((req) => req.url.startsWith('/api/v1/'))) {
      const places = pending.request.url.includes('/emplacements');
      pending.flush({
        data: places ? [{ id: 'e1', code: 'B12', nom: 'Bureau 12' }] : [],
        meta: { total: places ? 1 : 0, page: 1, limit: 100, totalPages: places ? 1 : 0 },
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('liste les constats avec le bien, l’état, l’auteur et le commentaire', async () => {
    const root = await render(['inventaires:read', 'biens:read', 'documents:read'], [entry()]);
    const text = root.textContent ?? '';
    expect(text).toContain('INF-SIEGE-2026-0001');
    expect(text).toContain('Portable Dell');
    expect(text).toContain('Bon');
    expect(text).toContain('Aline Mballa');
    expect(text).toContain('Vu sur le bureau');
    expect(text).toContain('Photo');
    expect(root.querySelector('a[href="/biens/b1"]')).not.toBeNull();
  });

  it('masque le téléchargement de la photo sans documents:read', async () => {
    const root = await render(['inventaires:read', 'biens:read'], [entry()]);
    const buttons = Array.from(root.querySelectorAll('button')).map((button) => button.textContent?.trim());
    expect(buttons).not.toContain('Photo');
  });

  it('affiche un état vide quand aucun constat ne correspond', async () => {
    const root = await render(['inventaires:read'], []);
    expect(root.textContent).toContain('Aucun constat ne correspond à ces filtres.');
  });
});
