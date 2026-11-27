import { Department } from './entities/department.entity';

export interface DepartmentCostCenterRef {
  centreCoutId: string;
  principal: boolean;
}

export interface DepartmentResponse {
  id: string;
  code: string;
  nom: string;
  parentId: string | null;
  responsableId: string | null;
  siteId: string | null;
  actif: boolean;
  createdAt: Date;
  updatedAt: Date;
  centresCouts?: DepartmentCostCenterRef[];
}

export function toDepartmentResponse(
  department: Department,
  centresCouts?: DepartmentCostCenterRef[],
): DepartmentResponse {
  return {
    id: department.id,
    code: department.code,
    nom: department.nom,
    parentId: department.parentId,
    responsableId: department.responsableId,
    siteId: department.siteId,
    actif: department.actif,
    createdAt: department.createdAt,
    updatedAt: department.updatedAt,
    ...(centresCouts !== undefined ? { centresCouts } : {}),
  };
}
