import { AssetNature } from './enums/asset-nature.enum';
import { AssetFamily } from './entities/asset-family.entity';

export interface AssetFamilyResponse {
  id: string;
  code: string;
  libelle: string;
  description: string | null;
  nature: AssetNature;
  createdAt: Date;
  updatedAt: Date;
}

export function toAssetFamilyResponse(
  family: AssetFamily,
): AssetFamilyResponse {
  return {
    id: family.id,
    code: family.code,
    libelle: family.libelle,
    description: family.description,
    nature: family.nature,
    createdAt: family.createdAt,
    updatedAt: family.updatedAt,
  };
}
