import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Asset } from '../../core/api/models/assets';
import { Me } from '../../core/api/models/auth';
import { SessionStore } from '../../core/auth/session-store';
import { AssetDetailPage } from './asset-detail-page';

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

const asset = (patch: Partial<Asset> = {}): Asset => ({
  id: 'b1',
  version: 2,
  codeBien: 'INF-SIEGE-2026-0001',
  designation: 'Portable Dell',
  description: null,
  urlPhoto: null,
  categorieId: 'c1',
  emplacementId: 'e1',
  serviceId: null,
  centreCoutId: null,
  responsableId: null,
  bienParentId: null,
  etat: 'BON',
  statut: 'EN_SERVICE',
  marque: null,
  modele: null,
  numeroSerie: null,
  fournisseurId: null,
  dateAcquisition: '2026-01-15',
  dateMiseEnService: null,
  valeurAcquisition: 850000,
  valeurResiduelle: 0,
  devise: 'XAF',
  modeAmortissement: 'LINEAIRE',
  dureeAmortissementMois: 36,
  tauxAmortissement: null,
  coefficientDegressif: null,
  garantieFin: null,
  dateSortie: null,
  motifSortie: null,
  valeurCession: null,
  attributsSpecifiques: null,
  categorie: { id: 'c1', libelle: 'Informatique' },
  famille: { libelle: 'Matériel', nature: 'MATERIEL_INFORMATIQUE' },
  createdAt: '2026-01-15T08:00:00Z',
  updatedAt: '2026-01-15T08:00:00Z',
  codeBarreActif: null,
  ...patch,
});

describe('AssetDetailPage', () => {
  let http: HttpTestingController;

  async function render(permissions: string[], bien: Asset): Promise<HTMLElement> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture: ComponentFixture<AssetDetailPage> = TestBed.createComponent(AssetDetailPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/biens/b1').flush(bien);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    // Le résumé cherche le lieu du bien : sans droit de lecture, il se contente de le dire.
    for (const request of http.match((req) => req.url.startsWith('/api/v1/emplacements/'))) {
      request.flush(null, { status: 403, statusText: 'Forbidden' });
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'b1' })),
            snapshot: { paramMap: convertToParamMap({ id: 'b1' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(SessionStore).clear();
  });

  it('montre la fiche à un auditeur sans aucune action d’écriture', async () => {
    const root = await render(['biens:read', 'documents:read', 'amortissements:read'], asset());
    const text = root.textContent ?? '';
    expect(text).toContain('INF-SIEGE-2026-0001');
    expect(text).toContain('Portable Dell');
    expect(text).toContain('En service');
    expect(root.textContent).not.toContain('Modifier');
    expect(root.textContent).not.toContain('Sortie');
    expect(root.textContent).not.toContain('Annuler la sortie');
    expect(root.textContent).not.toContain('Supprimer');
    expect(root.querySelector('button[type="submit"]')).toBeNull();
  });

  it('propose Modifier et Sortie à un gestionnaire sur un bien en service', async () => {
    const root = await render(['biens:read', 'biens:update', 'biens:sortie'], asset());
    const text = root.textContent ?? '';
    expect(text).toContain('Modifier');
    expect(text).toContain('Sortie');
    expect(text).not.toContain('Annuler la sortie');
  });

  it('ne propose plus ni modification ni sortie sur un bien sorti, mais l’annulation si le droit existe', async () => {
    const sorti = asset({ statut: 'CEDE', dateSortie: '2026-06-01', motifSortie: 'Vente' });
    const root = await render(['biens:read', 'biens:update', 'biens:sortie', 'biens:annuler-sortie'], sorti);
    const links = Array.from(root.querySelectorAll('a, button')).map((element) => element.textContent?.trim() ?? '');
    expect(links).not.toContain('Modifier');
    expect(links.some((label) => label === 'Sortie')).toBe(false);
    expect(links.some((label) => label.includes('Annuler la sortie'))).toBe(true);
  });

  it('masque les onglets Documents et Plan sans les droits de lecture correspondants', async () => {
    const root = await render(['biens:read'], asset());
    const tabs = Array.from(root.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent?.trim());
    expect(tabs).toEqual(['Résumé', 'Code-barres', 'Historique']);
  });

  it('ajoute l’onglet Inventaires à qui peut lire les constats', async () => {
    const root = await render(['biens:read', 'inventaires:read'], asset());
    const tabs = Array.from(root.querySelectorAll('[role="tab"]')).map((tab) => tab.textContent?.trim());
    expect(tabs).toEqual(['Résumé', 'Code-barres', 'Historique', 'Inventaires']);
  });
});
