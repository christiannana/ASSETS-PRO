import { Permission } from './entities/permission.entity';
import { Role } from './entities/role.entity';

export interface PermissionResponse {
  id: string;
  code: string;
  libelle: string;
  module: string;
}

export interface RoleResponse {
  id: string;
  code: string;
  libelle: string;
  description: string | null;
  systeme: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  permissions?: PermissionResponse[];
}

export function toPermissionResponse(
  permission: Pick<Permission, 'id' | 'code' | 'libelle' | 'module'>,
): PermissionResponse {
  return {
    id: permission.id,
    code: permission.code,
    libelle: permission.libelle,
    module: permission.module,
  };
}

export function toRoleResponse(
  role: Role,
  permissions?: PermissionResponse[],
): RoleResponse {
  return {
    id: role.id,
    code: role.code,
    libelle: role.libelle,
    description: role.description,
    systeme: role.systeme,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
    deletedAt: role.deletedAt,
    ...(permissions !== undefined ? { permissions } : {}),
  };
}
