import { Component } from '@angular/core';
import { Role } from '../../../core/api/models/admin';
import { StatusLabel } from '../../../core/ui/labels';
import { tagCell, textCell } from '../../referentials/shared/cells';
import { ReferentialConfig } from '../../referentials/shared/referential-config';
import { ReferentialListPage } from '../../referentials/shared/referential-list-page';
import { RolePermissionsForm } from './role-permissions-form';
import { RoleForm } from './role-form';

type RoleState = 'SUPPRIME' | 'SYSTEME' | 'PERSONNALISE';

export const ROLE_STATE: Record<RoleState, StatusLabel> = {
  SUPPRIME: { label: 'Supprimé', tone: 'danger' },
  SYSTEME: { label: 'Système', tone: 'primary' },
  PERSONNALISE: { label: 'Personnalisé', tone: 'neutral' },
};

export function roleState(role: Role): RoleState {
  if (role.deletedAt !== null) {
    return 'SUPPRIME';
  }
  return role.systeme ? 'SYSTEME' : 'PERSONNALISE';
}

export const ROLES_CONFIG: ReferentialConfig<Role> = {
  path: '/roles',
  resource: 'roles',
  title: 'Rôles',
  subtitle: 'Ce que chaque rôle a le droit de faire.',
  singular: 'Rôle',
  feminine: false,
  describe: (item) => `le rôle ${item.code}`,
  form: RoleForm,
  softDeleted: (row) => row.deletedAt !== null,
  restorable: true,
  // Un rôle système ne se supprime jamais (l'API le refuse aussi, avec ROLE_SYSTEME).
  deletable: (row) => !row.systeme,
  actions: [
    {
      id: 'permissions',
      icon: 'security',
      label: 'Permissions',
      permission: 'read',
      title: (item) => `Permissions — ${item.code}`,
      form: RolePermissionsForm,
      width: 720,
    },
  ],
  filters: [
    {
      key: 'inclureSupprimes',
      label: 'Suppressions',
      options: [{ value: 'true', label: 'Avec les supprimés' }],
      emptyLabel: 'Sans les supprimés',
    },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code', cell: (row) => ({ text: row.code }) },
    { key: 'libelle', label: 'Libellé', sort: 'libelle', cell: (row) => ({ text: row.libelle }) },
    { key: 'description', label: 'Description', cell: (row) => textCell(row.description) },
    { key: 'etat', label: 'Type', cell: (row) => tagCell(ROLE_STATE, roleState(row)) },
  ],
};

@Component({
  selector: 'app-roles-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../../referentials/shared/page-host.css',
})
export class RolesPage {
  protected readonly config = ROLES_CONFIG;
}
