import { CostCenter } from './entities/cost-center.entity';

export interface CostCenterResponse {
  id: string;
  code: string;
  libelle: string;
  actif: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toCostCenterResponse(center: CostCenter): CostCenterResponse {
  return {
    id: center.id,
    code: center.code,
    libelle: center.libelle,
    actif: center.actif,
    createdAt: center.createdAt,
    updatedAt: center.updatedAt,
  };
}
