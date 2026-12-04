import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AssetListItem } from '../../core/api/models/assets';
import { Me } from '../../core/api/models/auth';
import { SessionStore } from '../../core/auth/session-store';
import { Confirmer } from '../../core/ui/confirm-dialog';
import { AssetsListPage } from './assets-list-page';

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

const row: AssetListItem = {
  id: 'b1',
  codeBien: 'INF-SIEGE-2026-0001',
  designation: 'Portable Dell',
  categorie: { id: 'c1', libelle: 'Informatique' },
  famille: { id: 'f1', libelle: 'Matériel', nature: 'MATERIEL_INFORMATIQUE' },
  emplacement: {
    site: { id: 's1', code: 'SIEGE', nom: 'Siège' },
    zone: { id: 'z1', code: 'Z1', nom: 'Zone 1' },
    emplacement: { id: 'e1', code: 'B12', nom: 'Bureau 12' },
  },
  service: null,
  statut: 'EN_SERVICE',
  etat: 'BON',
  valeurAcquisition: 850000,
  devise: 'XAF',
  codeBarreActif: null,
  createur: null,
};

const emptyPage = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } };

describe('AssetsListPage', () => {
  let http: HttpTestingController;

  function listRequests(): TestRequest[] {
    return http.match((req) => req.url === '/api/v1/biens');
  }

  async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  /** Les filtres déroulants chargent leurs listes (catégories, sites, services). */
  function answerLookups(): void {
    for (const request of http.match((req) => req.url !== '/api/v1/biens')) {
      request.flush(emptyPage);
    }
  }

  async function render(permissions: string[], statut: string | null = null) {
    const params = convertToParamMap(statut ? { statut } : {});
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Confirmer, useValue: { ask: () => Promise.resolve(false) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(params), snapshot: { queryParamMap: params } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture = TestBed.createComponent(AssetsListPage);
    await settle(fixture);
    answerLookups();
    await settle(fixture);
    return fixture;
  }
  afterEach(() => {
    answerLookups();
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  it('demande la première page triée par code et affiche le lieu, le statut et la valeur', async () => {
    const fixture = await render(['biens:read']);
    const [request] = listRequests();
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.get('sort')).toBe('codeBien:asc');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({ data: [row], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } });
    await settle(fixture);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('INF-SIEGE-2026-0001');
    expect(text).toContain('Siège › Bureau 12');
    expect(text).toContain('En service');
    expect(text).toContain('Bon');
    expect(text).toContain('850');
    expect(text).toContain('XAF');
  });

  it('applique le statut de l’adresse (lien du tableau de bord)', async () => {
    await render(['biens:read'], 'EN_MAINTENANCE');
    const requests = listRequests();
    const last = requests[requests.length - 1];
    expect(last.request.params.get('statut')).toBe('EN_MAINTENANCE');
    last.flush(emptyPage);
  });

  it('ne propose ni création ni export sans les droits', async () => {
    const fixture = await render(['biens:read']);
    listRequests().forEach((request) => request.flush(emptyPage));
    await settle(fixture);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Nouveau bien');
    expect(text).not.toContain('Exporter en Excel');
  });

  it('propose création et export avec biens:create et import-export:exporter', async () => {
    const fixture = await render(['biens:read', 'biens:create', 'import-export:exporter']);
    listRequests().forEach((request) => request.flush(emptyPage));
    await settle(fixture);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Nouveau bien');
    expect(text).toContain('Exporter en Excel');
  });

  it('n’offre pas l’export à qui n’a que import-export:exporter sans lire les biens', async () => {
    const fixture = await render(['import-export:exporter']);
    listRequests().forEach((request) => request.flush(emptyPage));
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Exporter en Excel');
  });

  it('déroule Fiche bien, Modifier et Supprimer selon les droits', async () => {
    const fixture = await render(['biens:read', 'biens:update', 'biens:delete']);
    const [request] = listRequests();
    request.flush({ data: [row], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } });
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('Fiche bien');
    const button = root.querySelector<HTMLButtonElement>('[aria-label="Actions pour INF-SIEGE-2026-0001"]');
    button?.click();
    await settle(fixture);

    const menu = root.querySelector('[role="menu"]')?.textContent ?? '';
    expect(menu).toContain('Fiche bien');
    expect(menu).toContain('Modifier');
    expect(menu).toContain('Supprimer');
  });

  it('masque Supprimer quand le bien a déjà un code-barres', async () => {
    const fixture = await render(['biens:read', 'biens:delete']);
    const [request] = listRequests();
    request.flush({
      data: [{ ...row, codeBarreActif: { valeur: row.codeBien, type: 'CODE128' } }],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('[aria-label="Actions pour INF-SIEGE-2026-0001"]')?.click();
    await settle(fixture);

    const menu = root.querySelector('[role="menu"]')?.textContent ?? '';
    expect(menu).toContain('Fiche bien');
    expect(menu).not.toContain('Supprimer');
  });

  it('ne propose ni Modifier ni Supprimer sans les droits', async () => {
    const fixture = await render(['biens:read']);
    const [request] = listRequests();
    request.flush({ data: [row], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } });
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('[aria-label="Actions pour INF-SIEGE-2026-0001"]')?.click();
    await settle(fixture);

    const menu = root.querySelector('[role="menu"]')?.textContent ?? '';
    expect(menu).toContain('Fiche bien');
    expect(menu).not.toContain('Modifier');
    expect(menu).not.toContain('Supprimer');
  });
});
