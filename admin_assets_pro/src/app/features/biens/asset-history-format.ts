import { AssetHistoryLine } from '../../core/api/models/assets';
import { ASSET_CONDITION, ASSET_STATUS, DEPRECIATION_METHOD } from '../../core/ui/labels';

/** Libellés français des champs d'un bien tels que le journal les nomme. */
export const FIELD_LABELS: Record<string, string> = {
  codeBien: 'Code du bien',
  designation: 'Désignation',
  description: 'Description',
  categorieId: 'Catégorie',
  emplacementId: 'Emplacement',
  serviceId: 'Service',
  centreCoutId: 'Centre de coûts',
  responsableId: 'Responsable',
  bienParentId: 'Bien parent',
  etat: 'État',
  statut: 'Statut',
  marque: 'Marque',
  modele: 'Modèle',
  numeroSerie: 'Numéro de série',
  fournisseurId: 'Fournisseur',
  dateAcquisition: 'Date d’acquisition',
  dateMiseEnService: 'Mise en service',
  valeurAcquisition: 'Valeur d’acquisition',
  valeurResiduelle: 'Valeur résiduelle',
  devise: 'Devise',
  modeAmortissement: 'Mode d’amortissement',
  dureeAmortissementMois: 'Durée d’amortissement (mois)',
  tauxAmortissement: 'Taux d’amortissement',
  coefficientDegressif: 'Coefficient dégressif',
  garantieFin: 'Fin de garantie',
  dateSortie: 'Date de sortie',
  motifSortie: 'Motif de sortie',
  valeurCession: 'Valeur de cession',
  attributsSpecifiques: 'Attributs spécifiques',
};

const ENUM_LABELS: Record<string, Record<string, { label: string }>> = {
  statut: ASSET_STATUS,
  etat: ASSET_CONDITION,
  modeAmortissement: DEPRECIATION_METHOD,
};

function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value === 'string') {
    return ENUM_LABELS[field]?.[value]?.label ?? value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'Oui' : 'Non';
  }
  return JSON.stringify(value);
}

/**
 * Lignes lisibles d'une entrée du journal : « Statut : En stock → En service ». Une référence
 * (service, emplacement…) s'affiche par le libellé que l'API a déjà résolu.
 */
export function describeHistory(line: AssetHistoryLine): string[] {
  if (line.transfert) {
    return [`Transfert ${line.transfert.reference}`];
  }
  if (line.action === 'INVENTAIRE' && line.referenceExterne && !line.champsModifies?.length) {
    return ['Constat d’inventaire, sans changement de la fiche.'];
  }
  if (line.action === 'CREATION') {
    return ['Bien créé.'];
  }
  const fields = line.champsModifies ?? Object.keys(line.nouvellesValeurs ?? {});
  return fields.map((field) => {
    const names = line.libelles[field];
    const before = names?.anciennes ?? formatValue(field, line.anciennesValeurs?.[field]);
    const after = names?.nouvelles ?? formatValue(field, line.nouvellesValeurs?.[field]);
    return `${FIELD_LABELS[field] ?? field} : ${before || '—'} → ${after || '—'}`;
  });
}
