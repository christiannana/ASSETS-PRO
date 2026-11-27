import { AssetStatus } from '../api/models/assets';

export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'strong';

export interface StatusLabel {
  label: string;
  tone: Tone;
}

/** Libellés et couleurs des statuts de bien (plan, section 5). Un seul endroit. */
export const ASSET_STATUS: Record<AssetStatus, StatusLabel> = {
  EN_STOCK: { label: 'En stock', tone: 'primary' },
  EN_SERVICE: { label: 'En service', tone: 'success' },
  EN_MAINTENANCE: { label: 'En maintenance', tone: 'warning' },
  CEDE: { label: 'Cédé', tone: 'neutral' },
  MIS_AU_REBUT: { label: 'Mis au rebut', tone: 'danger' },
  PERDU: { label: 'Perdu', tone: 'danger' },
  VOLE: { label: 'Volé', tone: 'danger' },
};

export const LOCATION_TYPE: Record<string, StatusLabel> = {
  BATIMENT: { label: 'Bâtiment', tone: 'neutral' },
  ETAGE: { label: 'Étage', tone: 'neutral' },
  AUTRE: { label: 'Autre', tone: 'neutral' },
};

export const PLACE_TYPE: Record<string, StatusLabel> = {
  BUREAU: { label: 'Bureau', tone: 'neutral' },
  SALLE: { label: 'Salle', tone: 'neutral' },
  ENTREPOT: { label: 'Entrepôt', tone: 'neutral' },
  ATELIER: { label: 'Atelier', tone: 'neutral' },
  LOCAL_TECHNIQUE: { label: 'Local technique', tone: 'neutral' },
  AUTRE: { label: 'Autre', tone: 'neutral' },
};

export const ASSET_NATURE: Record<string, StatusLabel> = {
  IMMOBILIER: { label: 'Immobilier', tone: 'neutral' },
  MOBILIER_EQUIPEMENT: { label: 'Mobilier et équipement', tone: 'neutral' },
  MATERIEL_INFORMATIQUE: { label: 'Matériel informatique', tone: 'neutral' },
  VEHICULE: { label: 'Véhicule', tone: 'neutral' },
  AUTRE: { label: 'Autre', tone: 'neutral' },
};

export const DEPRECIATION_METHOD: Record<string, StatusLabel> = {
  LINEAIRE: { label: 'Linéaire', tone: 'primary' },
  DEGRESSIF: { label: 'Dégressif', tone: 'primary' },
  NON_AMORTISSABLE: { label: 'Non amortissable', tone: 'neutral' },
};

export const ACTIVE_STATE: Record<string, StatusLabel> = {
  true: { label: 'Actif', tone: 'success' },
  false: { label: 'Inactif', tone: 'neutral' },
};

export const YES_NO: Record<string, StatusLabel> = {
  true: { label: 'Oui', tone: 'primary' },
  false: { label: 'Non', tone: 'neutral' },
};

/** Transforme un dictionnaire en options de liste déroulante. */
export function optionsOf(table: Record<string, StatusLabel>): { value: string; label: string }[] {
  return Object.entries(table).map(([value, item]) => ({ value, label: item.label }));
}

/** Ordre d'affichage des statuts de bien. */
export const ASSET_STATUS_ORDER = Object.keys(ASSET_STATUS) as AssetStatus[];

/** Libellé d'une valeur d'énumération, ou la valeur brute si elle est inconnue. */
export function statusLabel(table: Record<string, StatusLabel>, value: string): StatusLabel {
  return table[value] ?? { label: value, tone: 'neutral' };
}

export const ASSET_CONDITION: Record<string, StatusLabel> = {
  NEUF: { label: 'Neuf', tone: 'primary' },
  BON: { label: 'Bon', tone: 'success' },
  USAGE: { label: 'Usagé', tone: 'neutral' },
  DEFECTUEUX: { label: 'Défectueux', tone: 'warning' },
  HORS_SERVICE: { label: 'Hors service', tone: 'danger' },
};

export const DOCUMENT_TYPE: Record<string, StatusLabel> = {
  FACTURE: { label: 'Facture', tone: 'neutral' },
  BON_LIVRAISON: { label: 'Bon de livraison', tone: 'neutral' },
  GARANTIE: { label: 'Garantie', tone: 'neutral' },
  PV_RECEPTION: { label: 'PV de réception', tone: 'neutral' },
  PHOTO: { label: 'Photo', tone: 'neutral' },
  CONTRAT: { label: 'Contrat', tone: 'neutral' },
  AUTRE: { label: 'Autre', tone: 'neutral' },
};

/** Statuts qu'un bien peut prendre à la création, ou par modification (hors sortie). */
export const CREATION_STATUS = ['EN_STOCK', 'EN_SERVICE'] as const;
export const EDITABLE_STATUS = ['EN_STOCK', 'EN_SERVICE', 'EN_MAINTENANCE'] as const;

/** Statuts de sortie, atteints par `POST /biens/:id/sortie`. */
export const EXIT_STATUS = ['CEDE', 'MIS_AU_REBUT', 'PERDU', 'VOLE'] as const;

export const AUDIT_ACTION: Record<string, StatusLabel> = {
  CREATION: { label: 'Création', tone: 'success' },
  MODIFICATION: { label: 'Modification', tone: 'primary' },
  SUPPRESSION: { label: 'Suppression', tone: 'danger' },
  RESTAURATION: { label: 'Restauration', tone: 'primary' },
  TRANSFERT: { label: 'Transfert', tone: 'primary' },
  CHANGEMENT_STATUT: { label: 'Changement de statut', tone: 'warning' },
  SORTIE: { label: 'Sortie', tone: 'danger' },
  AJOUT_DOCUMENT: { label: 'Ajout de document', tone: 'neutral' },
  RETRAIT_DOCUMENT: { label: 'Retrait de document', tone: 'neutral' },
  GENERATION_CODE_BARRE: { label: 'Code-barres', tone: 'neutral' },
  INVENTAIRE: { label: 'Inventaire', tone: 'primary' },
  AMORTISSEMENT: { label: 'Amortissement', tone: 'neutral' },
  IMPORT: { label: 'Import', tone: 'neutral' },
};

export const PLAN_LINE_STATUS: Record<string, StatusLabel> = {
  PREVISIONNEL: { label: 'Prévisionnel', tone: 'neutral' },
  ENREGISTRE: { label: 'Enregistré', tone: 'primary' },
  VERROUILLE: { label: 'Verrouillé', tone: 'success' },
};

/** Statuts terminaux : le bien est sorti du patrimoine. */
export function isTerminalStatus(status: string): boolean {
  return (EXIT_STATUS as readonly string[]).includes(status);
}

/** Statuts d'un transfert (plan, section 5). */
export const TRANSFER_STATUS: Record<string, StatusLabel> = {
  BROUILLON: { label: 'Brouillon', tone: 'neutral' },
  SOUMIS: { label: 'Soumis', tone: 'primary' },
  VALIDE: { label: 'Validé', tone: 'success' },
  REJETE: { label: 'Rejeté', tone: 'danger' },
  ANNULE: { label: 'Annulé', tone: 'neutral' },
  EXECUTE: { label: 'Exécuté', tone: 'strong' },
};

export const TRANSFER_TYPE: Record<string, StatusLabel> = {
  TRANSFERT: { label: 'Transfert', tone: 'neutral' },
  AFFECTATION: { label: 'Affectation', tone: 'neutral' },
  RETOUR: { label: 'Retour', tone: 'neutral' },
};

/** Statuts d'une campagne d'inventaire (plan, section 5). */
export const CAMPAIGN_STATUS: Record<string, StatusLabel> = {
  PLANIFIEE: { label: 'Planifiée', tone: 'neutral' },
  EN_COURS: { label: 'En cours', tone: 'primary' },
  CLOTUREE: { label: 'Clôturée', tone: 'success' },
  ANNULEE: { label: 'Annulée', tone: 'neutral' },
};

export const CAMPAIGN_ROLE: Record<string, StatusLabel> = {
  AGENT: { label: 'Agent', tone: 'neutral' },
  SUPERVISEUR: { label: 'Superviseur', tone: 'primary' },
};

/** Statut d'une ligne d'inventaire (résultat d'un scan). */
export const LINE_STATUS: Record<string, StatusLabel> = {
  A_VERIFIER: { label: 'À vérifier', tone: 'neutral' },
  TROUVE: { label: 'Trouvé', tone: 'success' },
  DEPLACE: { label: 'Déplacé', tone: 'warning' },
  ETAT_DIFFERENT: { label: 'État différent', tone: 'warning' },
  NON_TROUVE: { label: 'Non trouvé', tone: 'danger' },
  SURPLUS: { label: 'Surplus', tone: 'primary' },
};

/** Avertissements d'un scan, tels que l'API les code. */
export const SCAN_WARNING: Record<string, string> = {
  CODE_BARRE_DESACTIVE: 'Ce code-barres a été désactivé : il a quand même été reconnu.',
  BIEN_SORTI: 'Ce bien est sorti du patrimoine.',
  REMPLACE_PAR_UN_SCAN_PLUS_RECENT: 'Un scan plus récent du même bien a remplacé celui-ci.',
};

/** Motifs pour lesquels l'application d'un écart a été ignorée. */
export const IGNORED_GAP: Record<string, string> = {
  ECART_DEJA_APPLIQUE: 'Écart déjà appliqué.',
  BIEN_INDISPONIBLE: 'Bien introuvable ou supprimé.',
  BIEN_SORTI: 'Bien sorti du patrimoine.',
  BIEN_DANS_TRANSFERT_ACTIF: 'Bien engagé dans un transfert en cours.',
  EMPLACEMENT_INDISPONIBLE: 'Emplacement constaté indisponible ou hors de votre périmètre.',
};

/** Raisons pour lesquelles un bien n'a pas de ligne d'amortissement dans un calcul. */
export const IGNORE_REASON: Record<string, string> = {
  NON_AMORTISSABLE: 'Bien non amortissable.',
  DONNEES_INCOMPLETES: 'Données d’amortissement incomplètes (mode, durée ou taux, dates).',
  AVANT_MISE_EN_SERVICE: 'Exercice antérieur à la mise en service.',
  TOTALEMENT_AMORTI: 'Bien totalement amorti avant cet exercice.',
  SORTI: 'Bien sorti du patrimoine avant cet exercice.',
  BIEN_INTROUVABLE: 'Bien introuvable ou hors de votre périmètre.',
};

/** Ce que le calcul a fait de chaque ligne. */
export const CALCULATION_ACTION: Record<string, StatusLabel> = {
  CREE: { label: 'Créée', tone: 'success' },
  MODIFIE: { label: 'Modifiée', tone: 'primary' },
  INCHANGE: { label: 'Inchangée', tone: 'neutral' },
  VERROUILLE: { label: 'Verrouillée', tone: 'success' },
  SUPPRIME: { label: 'Supprimée', tone: 'danger' },
};

/** Statuts d'un job d'import de biens. */
export const IMPORT_STATUS: Record<string, StatusLabel> = {
  EN_COURS: { label: 'En cours', tone: 'primary' },
  TERMINE: { label: 'Terminé', tone: 'success' },
  ECHEC: { label: 'Échec', tone: 'danger' },
  PARTIEL: { label: 'Partiel', tone: 'warning' },
};

/** Modes d'import. */
export const IMPORT_MODE: Record<string, StatusLabel> = {
  SIMULATION: { label: 'Simulation', tone: 'primary' },
  EXECUTION: { label: 'Exécution', tone: 'success' },
};
