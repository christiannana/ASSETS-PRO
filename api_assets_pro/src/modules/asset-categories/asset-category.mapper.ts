import { DepreciationMethod } from '../../common/enums/depreciation-method.enum';
import { AssetCategory } from './entities/asset-category.entity';

export interface AssetCategoryResponse {
  id: string;
  code: string;
  libelle: string;
  familleId: string;
  prefixeCode: string;
  amortissable: boolean;
  modeAmortissementDefaut: DepreciationMethod;
  dureeAmortissementDefautMois: number | null;
  tauxDefaut: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toRate(value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value.toFixed(4);
}

export function fromRate(value: string | null): number | null {
  return value === null ? null : Number(value);
}

export function toAssetCategoryResponse(
  category: AssetCategory,
): AssetCategoryResponse {
  return {
    id: category.id,
    code: category.code,
    libelle: category.libelle,
    familleId: category.familleId,
    prefixeCode: category.prefixeCode,
    amortissable: category.amortissable,
    modeAmortissementDefaut: category.modeAmortissementDefaut,
    dureeAmortissementDefautMois: category.dureeAmortissementDefautMois,
    tauxDefaut: fromRate(category.tauxDefaut),
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  };
}
