import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AssetListItem } from '../../core/api/models/assets';
import { Me } from '../../core/api/models/auth';
import { SessionStore } from '../../core/auth/session-store';
import { TransferFormPage } from './transfer-form-page';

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

const asset = (id: string): AssetListItem => ({
  id,
  codeBien: `BIEN-${id}`,
  designation: `Bien ${id}`,
  categorie: { id: 'c1', libelle: 'Informatique' },
  famille: { id: 'f1', libelle: 'Matériel', nature: 'MATERIEL_INFORMATIQUE' },
  emplacement: {
    site: ref('s1'),
    localisation: ref('l1'),
    zone: ref('z1'),
    emplacement: ref('e1'),
  },
  service: null,
  statut: 'EN_SERVICE',
  etat: 'BON',
  valeurAcquisition: 1000,
  devise: 'XAF',
  codeBarreActif: null,
});

describe('TransferFormPage', () => {
  let http: HttpTestingController;

  async function render(permissions: string[]): Promise<ComponentFixture<TransferFormPage>> {
    TestBed.inject(SessionStore).setMe(profile(permissions));
    const fixture = TestBed.createComponent(TransferFormPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    // Les listes de choix (sites, services, emplacements…) répondent vide : seul le formulaire compte ici.
    for (const request of http.match(() => true)) {
      request.flush({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } });
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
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
            paramMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({}) },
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

  it('n’offre l’affectation qu’à qui peut choisir un responsable (users:read)', async () => {
    const without = await render(['transferts:read', 'transferts:create']);
    const typesWithout = (without.componentInstance['typeOptions']() as { value: string }[]).map(
      (o) => o.value,
    );
    expect(typesWithout).toEqual(['TRANSFERT', 'RETOUR']);

    const withUsers = await render(['transferts:read', 'transferts:create', 'users:read']);
    const typesWith = (withUsers.componentInstance['typeOptions']() as { value: string }[]).map(
      (o) => o.value,
    );
    expect(typesWith).toEqual(['TRANSFERT', 'AFFECTATION', 'RETOUR']);
  });

  it('ne permet l’enregistrement qu’avec un motif, une destination et au moins un bien', async () => {
    const fixture = await render(['transferts:read', 'transferts:create']);
    const page = fixture.componentInstance;
    expect(page['canSave']()).toBe(false);

    page['model'].update((current) => ({
      ...current,
      motif: 'Déménagement',
      siteId: 's1',
      localisationId: 'l1',
      zoneId: 'z1',
      emplacementId: 'e9',
    }));
    expect(page['canSave']()).toBe(false);

    page['addAsset'](asset('b1'));
    expect(page['canSave']()).toBe(true);

    page['removeLine']('b1');
    expect(page['canSave']()).toBe(false);
  });

  it('refuse d’ajouter deux fois le même bien', async () => {
    const fixture = await render(['transferts:read', 'transferts:create']);
    const page = fixture.componentInstance;
    page['addAsset'](asset('b1'));
    page['addAsset'](asset('b1'));
    page['addAsset'](asset('b2'));
    expect((page['lines']() as unknown[]).length).toBe(2);
  });

  it('vide le responsable et l’emplacement quand on passe à un retour', async () => {
    const fixture = await render(['transferts:read', 'transferts:create', 'users:read']);
    const page = fixture.componentInstance;
    page['model'].update((current) => ({
      ...current,
      type: 'AFFECTATION',
      responsableId: 'u9',
      emplacementId: 'e1',
    }));
    fixture.detectChanges();
    page['model'].update((current) => ({ ...current, type: 'RETOUR' }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const request of http.match(() => true)) {
      request.flush({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } });
    }
    expect(page['model']().responsableId).toBe('');
    expect(page['model']().emplacementId).toBe('');
  });
});
