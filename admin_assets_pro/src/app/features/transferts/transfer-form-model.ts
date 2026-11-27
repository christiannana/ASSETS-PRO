import { AssetListItem, AssetPlace, AssetStatus } from '../../core/api/models/assets';
import { Transfer, TransferLineInput, TransferType } from '../../core/api/models/transfers';
import { blankToNull } from '../referentials/shared/form-utils';

/** Nombre maximal de biens par transfert (`MAX_TRANSFER_LINES` côté API). */
export const MAX_LINES = 500;

/** Longueurs maximales de l'API. */
export const MAX_MOTIF = 2000;
export const MAX_OBSERVATION = 1000;

/** `type` est une chaîne : les champs de formulaire sont typés `string` (voir `toTransferType`). */
export interface TransferFormModel {
  type: string;
  motif: string;
  siteId: string;
  localisationId: string;
  zoneId: string;
  emplacementId: string;
  serviceId: string;
  responsableId: string;
}

/** Un bien du brouillon, avec de quoi l'afficher sans appeler l'API. */
export interface FormLine {
  bienId: string;
  codeBien: string;
  designation: string;
  statut: AssetStatus;
  lieu: string;
  observation: string;
}

export function toTransferType(value: string): TransferType {
  return value === 'AFFECTATION' || value === 'RETOUR' ? value : 'TRANSFERT';
}

export function emptyTransferModel(): TransferFormModel {
  return {
    type: 'TRANSFERT',
    motif: '',
    siteId: '',
    localisationId: '',
    zoneId: '',
    emplacementId: '',
    serviceId: '',
    responsableId: '',
  };
}

/** Le responsable d'un retour est interdit par l'API : le formulaire le vide et le masque. */
export function allowsResponsible(type: string): boolean {
  return type !== 'RETOUR';
}

/** Un transfert et un retour exigent un emplacement ; une affectation, un responsable. */
export function requiresPlace(type: string): boolean {
  return type !== 'AFFECTATION';
}

export function requiresResponsible(type: string): boolean {
  return type === 'AFFECTATION';
}

export function placeLabel(place: AssetPlace | null): string {
  return place ? `${place.site.nom} › ${place.emplacement.nom}` : '—';
}

export function lineFromAsset(asset: AssetListItem): FormLine {
  return {
    bienId: asset.id,
    codeBien: asset.codeBien,
    designation: asset.designation,
    statut: asset.statut,
    lieu: placeLabel(asset.emplacement),
    observation: '',
  };
}

export function linesFromTransfer(transfer: Transfer): FormLine[] {
  return transfer.lignes.map((line) => ({
    bienId: line.bien.id,
    codeBien: line.bien.codeBien,
    designation: line.bien.designation,
    statut: line.bien.statut,
    lieu: placeLabel(line.emplacementSource),
    observation: line.observation ?? '',
  }));
}

/** Les niveaux du lieu (site, localisation, zone) sont fournis par la fiche, qui renvoie la position complète. */
export function modelFromTransfer(transfer: Transfer): TransferFormModel {
  const place = transfer.emplacementDestination;
  return {
    type: transfer.type,
    motif: transfer.motif ?? '',
    siteId: place?.site.id ?? '',
    localisationId: place?.localisation.id ?? '',
    zoneId: place?.zone.id ?? '',
    emplacementId: place?.emplacement.id ?? '',
    serviceId: transfer.serviceDestination?.id ?? '',
    responsableId: transfer.responsableDestination?.id ?? '',
  };
}

function lineInputs(lines: readonly FormLine[]): TransferLineInput[] {
  return lines.map((line) => {
    const observation = blankToNull(line.observation);
    return observation === null ? { bienId: line.bienId } : { bienId: line.bienId, observation };
  });
}

function destination(model: TransferFormModel) {
  return {
    emplacementDestinationId: model.emplacementId || null,
    serviceDestinationId: model.serviceId || null,
    responsableDestinationId: allowsResponsible(model.type) ? model.responsableId || null : null,
  };
}

/** Corps de `POST /transferts` : les destinations vides sont omises. */
export function createPayload(model: TransferFormModel, lines: readonly FormLine[]) {
  const target = destination(model);
  return {
    type: toTransferType(model.type),
    motif: model.motif.trim(),
    ...(target.emplacementDestinationId
      ? { emplacementDestinationId: target.emplacementDestinationId }
      : {}),
    ...(target.serviceDestinationId ? { serviceDestinationId: target.serviceDestinationId } : {}),
    ...(target.responsableDestinationId
      ? { responsableDestinationId: target.responsableDestinationId }
      : {}),
    lignes: lineInputs(lines),
  };
}

/** Vrai si la liste des biens ou une observation diffère du brouillon enregistré. */
export function linesChanged(original: Transfer, lines: readonly FormLine[]): boolean {
  if (original.lignes.length !== lines.length) {
    return true;
  }
  const before = new Map(
    original.lignes.map((line) => [line.bien.id, (line.observation ?? '').trim()]),
  );
  return lines.some((line) => before.get(line.bienId) !== line.observation.trim());
}

/**
 * Corps de `PATCH /transferts/:id`. Les champs de destination absents sont fusionnés avec les anciens côté API :
 * on envoie donc toujours les trois, avec `null` pour vider. Les biens ne partent que s'ils ont changé.
 */
export function updatePayload(
  original: Transfer,
  model: TransferFormModel,
  lines: readonly FormLine[],
) {
  return {
    version: original.version,
    type: toTransferType(model.type),
    motif: model.motif.trim(),
    ...destination(model),
    ...(linesChanged(original, lines) ? { lignes: lineInputs(lines) } : {}),
  };
}
