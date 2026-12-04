import { moneyToNumber } from '../../common/assets/money';
import type { Asset } from './entities/asset.entity';

/** Image of an asset stored in the audit journal (shared by the CRUD and the Excel import). */
export type AssetSnapshotSource = Pick<
  Asset,
  | 'codeBien'
  | 'designation'
  | 'description'
  | 'urlPhoto'
  | 'categorieId'
  | 'emplacementId'
  | 'serviceId'
  | 'centreCoutId'
  | 'responsableId'
  | 'bienParentId'
  | 'etat'
  | 'statut'
  | 'marque'
  | 'modele'
  | 'numeroSerie'
  | 'fournisseurId'
  | 'dateAcquisition'
  | 'dateMiseEnService'
  | 'valeurAcquisition'
  | 'valeurResiduelle'
  | 'devise'
  | 'modeAmortissement'
  | 'dureeAmortissementMois'
  | 'tauxAmortissement'
  | 'coefficientDegressif'
  | 'garantieFin'
  | 'dateSortie'
  | 'motifSortie'
  | 'valeurCession'
  | 'attributsSpecifiques'
>;

export function assetSnapshot(
  asset: AssetSnapshotSource,
): Record<string, unknown> {
  return {
    codeBien: asset.codeBien,
    designation: asset.designation,
    description: asset.description,
    urlPhoto: asset.urlPhoto,
    categorieId: asset.categorieId,
    emplacementId: asset.emplacementId,
    serviceId: asset.serviceId,
    centreCoutId: asset.centreCoutId,
    responsableId: asset.responsableId,
    bienParentId: asset.bienParentId,
    etat: asset.etat,
    statut: asset.statut,
    marque: asset.marque,
    modele: asset.modele,
    numeroSerie: asset.numeroSerie,
    fournisseurId: asset.fournisseurId,
    dateAcquisition: asset.dateAcquisition,
    dateMiseEnService: asset.dateMiseEnService,
    valeurAcquisition: moneyToNumber(asset.valeurAcquisition),
    valeurResiduelle: moneyToNumber(asset.valeurResiduelle),
    devise: asset.devise,
    modeAmortissement: asset.modeAmortissement,
    dureeAmortissementMois: asset.dureeAmortissementMois,
    tauxAmortissement: asset.tauxAmortissement,
    coefficientDegressif: asset.coefficientDegressif,
    garantieFin: asset.garantieFin,
    dateSortie: asset.dateSortie,
    motifSortie: asset.motifSortie,
    valeurCession:
      asset.valeurCession === null ? null : moneyToNumber(asset.valeurCession),
    attributsSpecifiques: asset.attributsSpecifiques,
  };
}
