export type LocationType = 'BATIMENT' | 'ETAGE' | 'AUTRE';

export type PlaceType = 'BUREAU' | 'SALLE' | 'ENTREPOT' | 'ATELIER' | 'LOCAL_TECHNIQUE' | 'AUTRE';

export type AssetNature =
  | 'IMMOBILIER'
  | 'MOBILIER_EQUIPEMENT'
  | 'MATERIEL_INFORMATIQUE'
  | 'VEHICULE'
  | 'AUTRE';

export type DepreciationMethod = 'LINEAIRE' | 'DEGRESSIF' | 'NON_AMORTISSABLE';

interface Audited {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface Site extends Audited {
  code: string;
  nom: string;
  adresse: string | null;
  ville: string | null;
  pays: string | null;
  latitude: number | null;
  longitude: number | null;
  actif: boolean;
}

export interface Localisation extends Audited {
  code: string;
  nom: string;
  type: LocationType;
  siteId: string;
}

export interface Zone extends Audited {
  code: string;
  nom: string;
  localisationId: string;
}

export interface Emplacement extends Audited {
  code: string;
  nom: string;
  type: PlaceType;
  zoneId: string;
  capacite: number | null;
}

export interface CentreCout extends Audited {
  code: string;
  libelle: string;
  actif: boolean;
}

export interface Fournisseur extends Audited {
  code: string;
  raisonSociale: string;
  contactNom: string | null;
  telephone: string | null;
  email: string | null;
  adresse: string | null;
  actif: boolean;
}

export interface ServiceCentreCout {
  centreCoutId: string;
  principal: boolean;
}

export interface Service extends Audited {
  code: string;
  nom: string;
  parentId: string | null;
  responsableId: string | null;
  siteId: string | null;
  actif: boolean;
  /** Présent seulement sur `GET /services/:id` et après `PUT …/centres-couts`. */
  centresCouts?: ServiceCentreCout[];
}

export interface Famille extends Audited {
  code: string;
  libelle: string;
  description: string | null;
  nature: AssetNature;
}

export interface Categorie extends Audited {
  code: string;
  libelle: string;
  familleId: string;
  prefixeCode: string;
  amortissable: boolean;
  modeAmortissementDefaut: DepreciationMethod;
  dureeAmortissementDefautMois: number | null;
  tauxDefaut: number | null;
}

/** `GET /sites/:id/arborescence`. */
export interface ArbreEmplacement {
  id: string;
  code: string;
  nom: string;
  type: string;
}

export interface ArbreZone {
  id: string;
  code: string;
  nom: string;
  emplacements: ArbreEmplacement[];
}

export interface ArbreLocalisation {
  id: string;
  code: string;
  nom: string;
  type: string;
  zones: ArbreZone[];
}

export interface ArbreSite {
  id: string;
  code: string;
  nom: string;
  localisations: ArbreLocalisation[];
}
