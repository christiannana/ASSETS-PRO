export type AssetStatus =
  | 'EN_STOCK'
  | 'EN_SERVICE'
  | 'EN_MAINTENANCE'
  | 'CEDE'
  | 'MIS_AU_REBUT'
  | 'PERDU'
  | 'VOLE';

/** Réponse de `GET /biens/statistiques`. */
export interface BiensStatistiques {
  total: number;
  biensSansCalculAmortissement: number;
  parStatut: { statut: AssetStatus; nombre: number }[];
  parFamille: { id: string; libelle: string; nombre: number }[];
  parSite: { id: string; code: string; nom: string; nombre: number }[];
  valeurs: { devise: string; valeurAcquisition: number; vnc: number }[];
}

export type AssetCondition = 'NEUF' | 'BON' | 'USAGE' | 'DEFECTUEUX' | 'HORS_SERVICE';

export type DocumentType =
  | 'FACTURE'
  | 'BON_LIVRAISON'
  | 'GARANTIE'
  | 'PV_RECEPTION'
  | 'PHOTO'
  | 'CONTRAT'
  | 'AUTRE';

export type BarcodeType = 'CODE128' | 'QR' | 'EAN13';

export interface PlaceRef {
  id: string;
  code: string;
  nom: string;
}

/** Position complète d'un bien, telle que la liste et le scan la renvoient. */
export interface AssetPlace {
  site: PlaceRef;
  zone: PlaceRef;
  emplacement: PlaceRef;
}

export interface ActiveBarcode {
  valeur: string;
  type: BarcodeType;
}

/** Ligne de `GET /biens`. */
export interface AssetListItem {
  id: string;
  codeBien: string;
  designation: string;
  categorie: { id: string; libelle: string };
  famille: { id: string; libelle: string; nature: string };
  emplacement: AssetPlace;
  service: PlaceRef | null;
  createur: { id: string; prenom: string; nom: string } | null;
  statut: AssetStatus;
  etat: AssetCondition;
  valeurAcquisition: number;
  devise: string;
  codeBarreActif: ActiveBarcode | null;
}

/** `GET /biens/:id` (objet brut, sans enveloppe). Dates `AAAA-MM-JJ`. */
export interface Asset {
  id: string;
  version: number;
  codeBien: string;
  designation: string;
  description: string | null;
  urlPhoto: string | null;
  categorieId: string;
  emplacementId: string;
  serviceId: string | null;
  centreCoutId: string | null;
  responsableId: string | null;
  bienParentId: string | null;
  etat: AssetCondition;
  statut: AssetStatus;
  marque: string | null;
  modele: string | null;
  numeroSerie: string | null;
  fournisseurId: string | null;
  dateAcquisition: string;
  dateMiseEnService: string | null;
  valeurAcquisition: number;
  valeurResiduelle: number;
  devise: string;
  modeAmortissement: 'LINEAIRE' | 'DEGRESSIF' | 'NON_AMORTISSABLE';
  dureeAmortissementMois: number | null;
  /** Texte décimal (`"33.3300"`), jamais un nombre. */
  tauxAmortissement: string | null;
  coefficientDegressif: string | null;
  garantieFin: string | null;
  dateSortie: string | null;
  motifSortie: string | null;
  valeurCession: number | null;
  attributsSpecifiques: Record<string, unknown> | null;
  categorie: { id: string; libelle: string };
  famille: { libelle: string; nature: string };
  createdAt: string;
  updatedAt: string;
  codeBarreActif: ActiveBarcode | null;
}

/** `GET /biens/:id/documents` : `{ data }` sans `meta`. */
export interface AssetDocument {
  id: string;
  nomOriginal: string;
  typeDocument: DocumentType;
  tailleOctets: number;
  description: string | null;
  mimeType: string;
  createdAt: string;
}

/** `POST /biens/:id/code-barre`. */
export interface IssuedBarcode {
  id: string;
  valeur: string;
  type: BarcodeType;
  actif: boolean;
}

/** `GET /biens/scan/:valeur`. */
export interface AssetScan {
  id: string;
  codeBien: string;
  designation: string;
  statut: AssetStatus;
}

export interface AssetHistoryLine {
  id: string;
  action: string;
  anciennesValeurs: Record<string, unknown> | null;
  nouvellesValeurs: Record<string, unknown> | null;
  champsModifies: string[] | null;
  referenceExterne: string | null;
  transfert: { id: string; reference: string } | null;
  campagne: { id: string; code: string } | null;
  createdAt: string;
  utilisateur: { id: string; nom: string | null; prenom: string | null } | null;
  /** Libellés lisibles des références (service, emplacement…), par champ. */
  libelles: Record<string, { anciennes?: string | null; nouvelles?: string | null }>;
}

export type PlanLineStatus = 'PREVISIONNEL' | 'ENREGISTRE' | 'VERROUILLE';

export interface PlanLine {
  exercice: number;
  dateDebutPeriode: string | null;
  dateFinPeriode: string | null;
  dotation: number | null;
  cumulAmortissements: number | null;
  valeurNetteComptable: number | null;
  mode: string | null;
  statut: PlanLineStatus;
  ecart: boolean;
  enregistre: {
    dateDebutPeriode: string;
    dateFinPeriode: string;
    dotation: number;
    cumulAmortissements: number;
    valeurNetteComptable: number;
    mode: string;
  } | null;
}

/** `GET /biens/:id/plan-amortissement`. */
export interface DepreciationPlan {
  bien: { id: string; codeBien: string; designation: string };
  mode: string;
  prorata: string;
  dureeMois: number;
  debutAmortissement: string;
  dateSortie: string | null;
  coefficient: number | string | null;
  baseAmortissable: number;
  plan: PlanLine[];
}
