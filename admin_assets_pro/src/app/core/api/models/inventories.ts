import { AssetCondition, AssetDocument, AssetPlace, AssetStatus, PlaceRef } from './assets';
import { Page } from './page';
import { PersonRef } from './transfers';

export type CampaignStatus = 'PLANIFIEE' | 'EN_COURS' | 'CLOTUREE' | 'ANNULEE';

export type CampaignRole = 'AGENT' | 'SUPERVISEUR';

export type LineStatus =
  'A_VERIFIER' | 'TROUVE' | 'NON_TROUVE' | 'DEPLACE' | 'SURPLUS' | 'ETAT_DIFFERENT';

/** En-tête commun à la liste et à la fiche. Les dates sans heure sont en `AAAA-MM-JJ`. */
export interface CampaignHeader {
  id: string;
  code: string;
  libelle: string;
  description: string | null;
  statut: CampaignStatus;
  dateDebut: string;
  dateFin: string;
  dateCloture: string | null;
  responsable: PersonRef | null;
  cloturePar: PersonRef | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** Ligne de `GET /campagnes-inventaire`. */
export interface CampaignListItem extends CampaignHeader {
  nombreLignes: number;
  nombreTraitees: number;
  tauxCouverture: number;
}

/** Un élément du périmètre : un site, et au choix une localisation et une zone. */
export interface CampaignScopeEntry {
  id: string;
  site: PlaceRef;
  localisation: PlaceRef | null;
  zone: PlaceRef | null;
}

export interface CampaignAgentEntry {
  id: string;
  user: PersonRef | null;
  zone: PlaceRef | null;
  roleCampagne: CampaignRole;
}

/** Comptes de la campagne ; `total` et `traitees` ne comptent que les lignes d'un bien. */
export interface CampaignProgressSummary {
  total: number;
  traitees: number;
  tauxCouverture: number;
  surplus: number;
  parStatut: Record<LineStatus, number>;
}

/** `GET /campagnes-inventaire/:id` (objet brut). Renvoyé aussi par chaque action du circuit. */
export interface Campaign extends CampaignHeader {
  perimetres: CampaignScopeEntry[];
  agents: CampaignAgentEntry[];
  documents: AssetDocument[];
  avancement: CampaignProgressSummary;
}

/** `POST …/demarrer` : la fiche et le nombre de lignes créées. */
export interface StartedCampaign extends Campaign {
  lignesGenerees: number;
}

export interface ProgressByZone {
  zone: PlaceRef | null;
  total: number;
  traitees: number;
  tauxCouverture: number;
}

export interface ProgressByAgent {
  agent: PersonRef | null;
  scans: number;
  dernierScan: string | null;
}

/** `GET …/avancement`. */
export interface CampaignProgress extends CampaignProgressSummary {
  parZone: ProgressByZone[];
  parAgent: ProgressByAgent[];
}

/** Ligne d'inventaire : un bien attendu, ou un code inconnu scanné (`bien` vaut alors null). */
export interface CampaignLine {
  id: string;
  statutLigne: LineStatus;
  bien: { id: string; codeBien: string; designation: string; statut: AssetStatus } | null;
  codeScanne: string | null;
  emplacementTheorique: AssetPlace | null;
  emplacementConstate: AssetPlace | null;
  etatConstate: AssetCondition | null;
  scannePar: PersonRef | null;
  scanneLe: string | null;
  ecartValide: boolean;
  ecartValideLe: string | null;
  ecartAppliqueLe: string | null;
  commentaire: string | null;
  photoDocumentId: string | null;
}

/** `GET …/ecarts` : la page de lignes et le résumé de tous les écarts de la campagne. */
export interface CampaignGapsPage extends Page<CampaignLine> {
  resume: {
    parType: Record<string, number>;
    total: number;
    valides: number;
    appliques: number;
  };
}

export interface IgnoredGap {
  ligneId: string;
  codeBien: string | null;
  code: string;
}

/** `POST …/ecarts/appliquer`. */
export interface ApplyGapsResult {
  appliquees: number;
  sansEffet: number;
  ignorees: IgnoredGap[];
}

/** `POST …/scans`. `bien` vaut null pour un code inconnu (surplus). */
export interface ScanResult {
  ligne: {
    id: string;
    statutLigne: LineStatus;
    scanneLe: string;
    codeScanne: string;
    emplacementConstateId: string;
    etatConstate: AssetCondition | null;
    photoDocumentId: string | null;
  };
  bien: {
    id: string;
    codeBien: string;
    designation: string;
    statut: AssetStatus;
    etatActuel: AssetCondition;
    emplacementTheorique: { id: string; code: string; nom: string } | null;
  } | null;
  avertissements: string[];
}

export interface CampaignScopeInput {
  siteId: string;
  localisationId?: string;
  zoneId?: string;
}

export interface CampaignAgentInput {
  userId: string;
  roleCampagne: CampaignRole;
  zoneId?: string;
}
