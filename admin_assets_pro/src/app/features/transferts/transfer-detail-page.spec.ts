import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Me } from '../../core/api/models/auth';
import { Transfer, TransferStatus } from '../../core/api/models/transfers';
import { SessionStore } from '../../core/auth/session-store';
import { TransferDetailPage } from './transfer-detail-page';

function profile(id: string, permissions: string[]): Me {
  return {
    id,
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

const transfer = (statut: TransferStatus): Transfer => ({
  id: 't1',
  reference: 'TRF-2026-00017',
  type: 'TRANSFERT',
  statut,
  motif: 'Réorganisation du service',
  nombreBiens: 2,
  serviceSource: null,
  serviceDestination: ref('sv1'),
  emplacementDestination: {
    site: ref('s1'),
    localisation: ref('l1'),
    zone: ref('z1'),
    emplacement: ref('e1'),
  },
  demandeur: { id: 'requester', nom: 'Dupont', prenom: 'Awa' },
  valideur: null,
  dateDemande: '2026-03-01T08:00:00.000Z',
  dateValidation: null,
  dateExecution: null,
  version: 3,
  commentaireValidation: null,
  responsableDestination: null,
  createdAt: '2026-03-01T08:00:00.000Z',
  updatedAt: '2026-03-01T08:00:00.000Z',
  lignes: [
    {
      id: 'l1',
      bien: { id: 'b1', codeBien: 'INF-0001', designation: 'Portable Dell', statut: 'EN_SERVICE' },
      emplacementSource: null,
      serviceSource: null,
      responsableSource: null,
      etatAuDepart: 'BON',
      observation: null,
    },
  ],
  documents: [],
});

const CIRCUIT = [
  'transferts:read',
  'transferts:update',
  'transferts:soumettre',
  'transferts:valider',
  'transferts:rejeter',
  'transferts:annuler',
  'transferts:executer',
  'transferts:delete',
];

describe('TransferDetailPage', () => {
  let http: HttpTestingController;

  async function render(
    userId: string,
    permissions: string[],
    statut: TransferStatus,
  ): Promise<string[]> {
    TestBed.inject(SessionStore).setMe(profile(userId, permissions));
    const fixture: ComponentFixture<TransferDetailPage> =
      TestBed.createComponent(TransferDetailPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/transferts/t1').flush(transfer(statut));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return Array.from(root.querySelectorAll('.actions button')).map(
      (button) => button.textContent?.trim() ?? '',
    );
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
            paramMap: of(convertToParamMap({ id: 't1' })),
            snapshot: { paramMap: convertToParamMap({ id: 't1' }) },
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

  it('propose au demandeur d’un brouillon : modifier, soumettre, annuler, supprimer', async () => {
    const buttons = await render('requester', CIRCUIT, 'BROUILLON');
    expect(buttons).toEqual(['Modifier', 'Soumettre', 'Annuler le transfert', 'Supprimer']);
  });

  it('masque valider et rejeter au demandeur d’un transfert soumis, même avec les permissions', async () => {
    const buttons = await render('requester', CIRCUIT, 'SOUMIS');
    expect(buttons).toEqual(['Annuler le transfert']);
  });

  it('propose valider, rejeter et annuler à un autre responsable', async () => {
    const buttons = await render('someone-else', CIRCUIT, 'SOUMIS');
    expect(buttons).toEqual(['Valider', 'Rejeter', 'Annuler le transfert']);
  });

  it('propose exécuter à un gestionnaire sur un transfert validé, pas à un responsable', async () => {
    expect(await render('manager', CIRCUIT, 'VALIDE')).toEqual([
      'Exécuter',
      'Annuler le transfert',
    ]);
    const withoutExecute = CIRCUIT.filter((permission) => permission !== 'transferts:executer');
    expect(await render('responsable', withoutExecute, 'VALIDE')).toEqual(['Annuler le transfert']);
  });

  it('n’offre aucune action d’écriture sur un transfert exécuté, rejeté ou annulé', async () => {
    for (const statut of ['EXECUTE', 'REJETE', 'ANNULE'] as const) {
      expect(await render('manager', CIRCUIT, statut)).toEqual([]);
    }
  });

  it('montre la fiche en lecture seule à un auditeur', async () => {
    TestBed.inject(SessionStore).setMe(profile('auditor', ['transferts:read']));
    const fixture = TestBed.createComponent(TransferDetailPage);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/transferts/t1').flush(transfer('SOUMIS'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';
    expect(text).toContain('TRF-2026-00017');
    expect(text).toContain('Soumis');
    expect(text).toContain('Réorganisation du service');
    expect(root.querySelectorAll('.actions button').length).toBe(0);
    const tabs = Array.from(root.querySelectorAll('[role="tab"]')).map((tab) =>
      tab.textContent?.trim(),
    );
    expect(tabs).toEqual(['Résumé', 'Biens (1)']);
  });
});
