import { Asset, AssetCondition, AssetStatus } from '../../core/api/models/assets';
import { fromIsoDate, toIsoDate } from '../../core/ui/date-format';
import { formatRate } from '../../core/ui/number-format';
import { blankToNull, normalizeCode, numberOrNull } from '../referentials/shared/form-utils';

/** Tout ce que la page de création / modification manipule. Les nombres restent du texte saisi. */
export interface AssetFormModel {
  codeBien: string;
  designation: string;
  description: string;
  urlPhoto: string;
  categorieId: string;
  etat: AssetCondition;
  statut: AssetStatus;
  siteId: string;
  zoneId: string;
  emplacementId: string;
  serviceId: string;
  centreCoutId: string;
  responsableId: string;
  fournisseurId: string;
  dateAcquisition: Date | null;
  dateMiseEnService: Date | null;
  garantieFin: Date | null;
  valeurAcquisition: string;
  valeurResiduelle: string;
  devise: string;
  numeroFacture: string;
  numeroBonCommande: string;
  marque: string;
  modele: string;
  numeroSerie: string;
  modeAmortissement: string;
  dureeAmortissementMois: string;
  tauxAmortissement: string;
  coefficientDegressif: string;
}

export function emptyAssetModel(): AssetFormModel {
  return {
    codeBien: '',
    designation: '',
    description: '',
    urlPhoto: '',
    categorieId: '',
    etat: 'BON',
    statut: 'EN_STOCK',
    siteId: '',
    zoneId: '',
    emplacementId: '',
    serviceId: '',
    centreCoutId: '',
    responsableId: '',
    fournisseurId: '',
    dateAcquisition: null,
    dateMiseEnService: null,
    garantieFin: null,
    valeurAcquisition: '',
    valeurResiduelle: '',
    devise: '',
    numeroFacture: '',
    numeroBonCommande: '',
    marque: '',
    modele: '',
    numeroSerie: '',
    modeAmortissement: '',
    dureeAmortissementMois: '',
    tauxAmortissement: '',
    coefficientDegressif: '',
  };
}

/** Taux et coefficient arrivent en texte décimal (`"33.3300"`) : on retire les zéros inutiles. */
function decimalText(value: string | null): string {
  if (value === null || value === '') {
    return '';
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? value : formatRate(parsed);
}

/**
 * Valeurs de départ d'une modification. Le site et la zone ne sont pas dans
 * le détail de l'API : ils sont rétablis ensuite à partir de `emplacementId`.
 * `numeroFacture` et `numeroBonCommande` n'y sont pas non plus : les champs démarrent vides.
 */
export function modelFromAsset(asset: Asset): AssetFormModel {
  return {
    codeBien: asset.codeBien,
    designation: asset.designation,
    description: asset.description ?? '',
    urlPhoto: asset.urlPhoto ?? '',
    categorieId: asset.categorieId,
    etat: asset.etat,
    statut: asset.statut,
    siteId: '',
    zoneId: '',
    emplacementId: asset.emplacementId,
    serviceId: asset.serviceId ?? '',
    centreCoutId: asset.centreCoutId ?? '',
    responsableId: asset.responsableId ?? '',
    fournisseurId: asset.fournisseurId ?? '',
    dateAcquisition: fromIsoDate(asset.dateAcquisition),
    dateMiseEnService: fromIsoDate(asset.dateMiseEnService),
    garantieFin: fromIsoDate(asset.garantieFin),
    valeurAcquisition: String(asset.valeurAcquisition),
    valeurResiduelle: String(asset.valeurResiduelle),
    devise: asset.devise,
    numeroFacture: '',
    numeroBonCommande: '',
    marque: asset.marque ?? '',
    modele: asset.modele ?? '',
    numeroSerie: asset.numeroSerie ?? '',
    modeAmortissement: asset.modeAmortissement,
    dureeAmortissementMois: asset.dureeAmortissementMois?.toString() ?? '',
    tauxAmortissement: decimalText(asset.tauxAmortissement),
    coefficientDegressif: decimalText(asset.coefficientDegressif),
  };
}

/** Corps de `POST /biens` : seulement ce qui est renseigné, le reste vient de la catégorie. */
export function createPayload(model: AssetFormModel): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    codeBien: normalizeCode(model.codeBien),
    designation: model.designation.trim(),
    categorieId: model.categorieId,
    emplacementId: model.emplacementId,
    dateAcquisition: toIsoDate(model.dateAcquisition),
    valeurAcquisition: numberOrNull(model.valeurAcquisition),
    etat: model.etat,
    statut: model.statut,
  };
  const text: [string, string][] = [
    ['description', model.description],
    ['urlPhoto', model.urlPhoto],
    ['marque', model.marque],
    ['modele', model.modele],
    ['numeroSerie', model.numeroSerie],
    ['numeroFacture', model.numeroFacture],
    ['numeroBonCommande', model.numeroBonCommande],
    ['serviceId', model.serviceId],
    ['centreCoutId', model.centreCoutId],
    ['responsableId', model.responsableId],
    ['fournisseurId', model.fournisseurId],
  ];
  for (const [key, value] of text) {
    const trimmed = blankToNull(value);
    if (trimmed !== null) {
      payload[key] = trimmed;
    }
  }
  const devise = blankToNull(model.devise);
  if (devise !== null) {
    payload['devise'] = devise.toUpperCase();
  }
  for (const [key, date] of [
    ['dateMiseEnService', model.dateMiseEnService],
    ['garantieFin', model.garantieFin],
  ] as const) {
    if (date) {
      payload[key] = toIsoDate(date);
    }
  }
  const numbers: [string, string][] = [
    ['valeurResiduelle', model.valeurResiduelle],
    ['dureeAmortissementMois', model.dureeAmortissementMois],
    ['tauxAmortissement', model.tauxAmortissement],
    ['coefficientDegressif', model.coefficientDegressif],
  ];
  for (const [key, value] of numbers) {
    const parsed = numberOrNull(value);
    if (parsed !== null) {
      payload[key] = parsed;
    }
  }
  if (model.modeAmortissement !== '') {
    payload['modeAmortissement'] = model.modeAmortissement;
  }
  return payload;
}

function sameNumber(raw: string, original: number | string | null): boolean {
  const next = numberOrNull(raw);
  const before = original === null || original === '' ? null : Number(original);
  return next === before;
}

/**
 * Corps de `PATCH /biens/:id` : seulement les champs que l'utilisateur a changés, plus `version`.
 * Envoyer une valeur inchangée suffirait à déclencher le 409 `AMORTISSEMENT_EXISTANT` sur un
 * bien déjà amorti. Quand `lockDepreciation` est vrai, ces champs ne partent jamais.
 */
export function updatePayload(
  original: Asset,
  model: AssetFormModel,
  lockDepreciation: boolean,
): Record<string, unknown> {
  const payload: Record<string, unknown> = { version: original.version };

  const nullableText: ['description' | 'urlPhoto' | 'marque' | 'modele' | 'numeroSerie', string | null][] = [
    ['description', original.description],
    ['urlPhoto', original.urlPhoto],
    ['marque', original.marque],
    ['modele', original.modele],
    ['numeroSerie', original.numeroSerie],
  ];
  for (const [key, before] of nullableText) {
    const next = blankToNull(model[key]);
    if (next !== (before === null ? null : before.trim() || null)) {
      payload[key] = next;
    }
  }
  // Absents du détail de l'API : envoyés seulement quand on les renseigne.
  for (const key of ['numeroFacture', 'numeroBonCommande'] as const) {
    const next = blankToNull(model[key]);
    if (next !== null) {
      payload[key] = next;
    }
  }

  const designation = model.designation.trim();
  if (designation !== original.designation) {
    payload['designation'] = designation;
  }
  if (model.etat !== original.etat) {
    payload['etat'] = model.etat;
  }
  if (model.statut !== original.statut) {
    payload['statut'] = model.statut;
  }
  if (model.emplacementId !== original.emplacementId) {
    payload['emplacementId'] = model.emplacementId;
  }
  const links: [string, string, string | null][] = [
    ['serviceId', model.serviceId, original.serviceId],
    ['centreCoutId', model.centreCoutId, original.centreCoutId],
    ['responsableId', model.responsableId, original.responsableId],
    ['fournisseurId', model.fournisseurId, original.fournisseurId],
  ];
  for (const [key, value, before] of links) {
    if (value !== (before ?? '')) {
      payload[key] = value === '' ? null : value;
    }
  }
  if (toIsoDate(model.dateAcquisition) !== original.dateAcquisition.slice(0, 10)) {
    payload['dateAcquisition'] = toIsoDate(model.dateAcquisition);
  }
  if (toIsoDate(model.garantieFin) !== (original.garantieFin ?? '').slice(0, 10)) {
    payload['garantieFin'] = model.garantieFin ? toIsoDate(model.garantieFin) : null;
  }
  const devise = model.devise.trim().toUpperCase();
  if (devise !== '' && devise !== original.devise) {
    payload['devise'] = devise;
  }

  if (!lockDepreciation) {
    if (!sameNumber(model.valeurAcquisition, original.valeurAcquisition)) {
      payload['valeurAcquisition'] = numberOrNull(model.valeurAcquisition);
    }
    if (!sameNumber(model.valeurResiduelle, original.valeurResiduelle)) {
      payload['valeurResiduelle'] = numberOrNull(model.valeurResiduelle) ?? 0;
    }
    if (toIsoDate(model.dateMiseEnService) !== (original.dateMiseEnService ?? '').slice(0, 10)) {
      payload['dateMiseEnService'] = model.dateMiseEnService ? toIsoDate(model.dateMiseEnService) : null;
    }
    if (model.modeAmortissement !== '' && model.modeAmortissement !== original.modeAmortissement) {
      payload['modeAmortissement'] = model.modeAmortissement;
    }
    if (!sameNumber(model.dureeAmortissementMois, original.dureeAmortissementMois)) {
      payload['dureeAmortissementMois'] = numberOrNull(model.dureeAmortissementMois);
    }
    if (!sameNumber(model.tauxAmortissement, original.tauxAmortissement)) {
      payload['tauxAmortissement'] = numberOrNull(model.tauxAmortissement);
    }
    if (!sameNumber(model.coefficientDegressif, original.coefficientDegressif)) {
      payload['coefficientDegressif'] = numberOrNull(model.coefficientDegressif);
    }
  }
  return payload;
}

/** Vrai quand le corps ne contient que `version` : rien n'a changé, aucun appel nécessaire. */
export function isEmptyUpdate(payload: Record<string, unknown>): boolean {
  return Object.keys(payload).every((key) => key === 'version');
}
