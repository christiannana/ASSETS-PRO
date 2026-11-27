import { AssetCondition, AssetDocument, AssetPlace, AssetStatus, PlaceRef } from './assets';

export type TransferType = 'TRANSFERT' | 'AFFECTATION' | 'RETOUR';

export type TransferStatus = 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'REJETE' | 'ANNULE' | 'EXECUTE';

/** `{ id, nom, prenom }` : demandeur, valideur, responsable. */
export interface PersonRef {
  id: string;
  nom: string;
  prenom: string;
}

/** Ligne de `GET /transferts`. Les dates sont des instants ISO. */
export interface TransferListItem {
  id: string;
  reference: string;
  type: TransferType;
  statut: TransferStatus;
  motif: string | null;
  nombreBiens: number;
  serviceSource: PlaceRef | null;
  serviceDestination: PlaceRef | null;
  emplacementDestination: AssetPlace | null;
  demandeur: PersonRef | null;
  valideur: PersonRef | null;
  dateDemande: string;
  dateValidation: string | null;
  dateExecution: string | null;
  version: number;
}

/** Un bien d'un transfert, avec sa position au moment de la demande (rafraîchie à la soumission). */
export interface TransferLine {
  id: string;
  bien: { id: string; codeBien: string; designation: string; statut: AssetStatus };
  emplacementSource: AssetPlace | null;
  serviceSource: PlaceRef | null;
  responsableSource: PersonRef | null;
  etatAuDepart: AssetCondition | null;
  observation: string | null;
}

/** `GET /transferts/:id` (objet brut, sans enveloppe). Renvoyé aussi par chaque action du circuit. */
export interface Transfer extends TransferListItem {
  commentaireValidation: string | null;
  responsableDestination: PersonRef | null;
  createdAt: string;
  updatedAt: string;
  lignes: TransferLine[];
  documents: AssetDocument[];
}

/** Corps d'une ligne à la création ou à la modification d'un brouillon. */
export interface TransferLineInput {
  bienId: string;
  observation?: string | null;
}
