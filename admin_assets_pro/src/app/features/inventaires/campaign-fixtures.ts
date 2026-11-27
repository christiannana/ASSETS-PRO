import { Me } from '../../core/api/models/auth';
import { Campaign, CampaignLine } from '../../core/api/models/inventories';

/** Données de test partagées par les specs de la phase Inventaires (jamais importé par le code de l'application). */
export function profile(id: string, permissions: string[]): Me {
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

export function campaignFixture(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: 'c1',
    code: 'INV-2026-0001',
    libelle: 'Inventaire annuel',
    description: 'Siège',
    statut: 'PLANIFIEE',
    dateDebut: '2026-11-02',
    dateFin: '2026-11-30',
    dateCloture: null,
    responsable: { id: 'u1', nom: 'Martin', prenom: 'Awa' },
    cloturePar: null,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z',
    version: 3,
    perimetres: [
      {
        id: 'p1',
        site: { id: 's1', code: 'SIEGE', nom: 'Siège' },
        localisation: { id: 'l1', code: 'BATA', nom: 'Bâtiment A' },
        zone: null,
      },
    ],
    agents: [
      {
        id: 'a1',
        user: { id: 'u2', nom: 'Diallo', prenom: 'Moussa' },
        zone: { id: 'z1', code: 'Z1', nom: 'Étage 1' },
        roleCampagne: 'AGENT',
      },
    ],
    documents: [],
    avancement: {
      total: 0,
      traitees: 0,
      tauxCouverture: 0,
      surplus: 0,
      parStatut: {
        A_VERIFIER: 0,
        TROUVE: 0,
        NON_TROUVE: 0,
        DEPLACE: 0,
        SURPLUS: 0,
        ETAT_DIFFERENT: 0,
      },
    },
    ...overrides,
  };
}

export function lineFixture(overrides: Partial<CampaignLine> = {}): CampaignLine {
  return {
    id: 'ln1',
    statutLigne: 'DEPLACE',
    bien: { id: 'b1', codeBien: 'INF-0001', designation: 'Portable Dell', statut: 'EN_SERVICE' },
    codeScanne: 'INF-0001',
    emplacementTheorique: {
      site: { id: 's1', code: 'SIEGE', nom: 'Siège' },
      localisation: { id: 'l1', code: 'BATA', nom: 'Bâtiment A' },
      zone: { id: 'z1', code: 'Z1', nom: 'Étage 1' },
      emplacement: { id: 'e1', code: 'B12', nom: 'Bureau 12' },
    },
    emplacementConstate: {
      site: { id: 's1', code: 'SIEGE', nom: 'Siège' },
      localisation: { id: 'l1', code: 'BATA', nom: 'Bâtiment A' },
      zone: { id: 'z1', code: 'Z1', nom: 'Étage 1' },
      emplacement: { id: 'e2', code: 'B14', nom: 'Bureau 14' },
    },
    etatConstate: null,
    scannePar: { id: 'u2', nom: 'Diallo', prenom: 'Moussa' },
    scanneLe: '2026-11-03T09:30:00Z',
    ecartValide: false,
    ecartValideLe: null,
    ecartAppliqueLe: null,
    commentaire: null,
    photoDocumentId: null,
    ...overrides,
  };
}
