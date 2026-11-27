import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { Me } from '../../core/api/models/auth';
import { TransferListItem } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { TransfertsListPage } from './transferts-list-page';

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

const ref = (id: string) => ({ id, code: id.toUpperCase(), nom: `Nom ${id}` });

const item = (patch: Partial<TransferListItem>): TransferListItem => ({
  id: 't1',
  reference: 'TRF-2026-00001',
  type: 'TRANSFERT',
  statut: 'SOUMIS',
  motif: 'Réorganisation',
  nombreBiens: 3,
  serviceSource: null,
  serviceDestination: null,
  emplacementDestination: {
    site: ref('s1'),
    localisation: ref('l1'),
    zone: ref('z1'),
    emplacement: ref('e1'),
  },
  demandeur: { id: 'u2', nom: 'Dupont', prenom: 'Awa' },
  valideur: null,
  dateDemande: '2026-03-01T08:00:00.000Z',
  dateValidation: null,
  dateExecution: null,
  version: 1,
  ...patch,
});

describe('TransfertsListPage', () => {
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

  async function render(permissions: string[], rows: TransferListItem[]): Promise<HTMLElement> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture = TestBed.createComponent(TransfertsListPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = http.expectOne((req) => req.url === '/api/v1/transferts');
    expect(request.request.params.get('sort')).toBe('dateDemande:desc');
    expect(request.request.params.get('page')).toBe('1');
    request.flush({ data: rows, meta: { total: rows.length, page: 1, limit: 20, totalPages: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('liste les transferts avec référence, statut, nombre de biens et destination', async () => {
    const root = await render(
      ['transferts:read'],
      [
        item({}),
        item({
          id: 't2',
          reference: 'TRF-2026-00002',
          statut: 'EXECUTE',
          nombreBiens: 1,
          type: 'RETOUR',
        }),
      ],
    );
    const text = root.textContent ?? '';
    expect(text).toContain('TRF-2026-00001');
    expect(text).toContain('Soumis');
    expect(text).toContain('Exécuté');
    expect(text).toContain('Retour');
    expect(text).toContain('Nom s1 › Nom e1');
    expect(text).toContain('Awa Dupont');
    expect(root.querySelectorAll('tr.mat-mdc-row').length).toBe(2);
  });

  it('ne propose « Nouveau transfert » qu’avec transferts:create', async () => {
    const reader = await render(['transferts:read'], [item({})]);
    expect(reader.textContent).not.toContain('Nouveau transfert');
    TestBed.inject(SessionStore).clear();

    const creator = await render(['transferts:read', 'transferts:create'], [item({})]);
    expect(creator.textContent).toContain('Nouveau transfert');
  });

  it('dit qu’il n’y a rien quand la liste est vide', async () => {
    const root = await render(['transferts:read'], []);
    expect(root.textContent).toContain('Aucun transfert pour le moment.');
  });
});
