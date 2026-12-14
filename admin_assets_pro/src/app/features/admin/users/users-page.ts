import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { User } from '../../../core/api/models/admin';
import { formatDateTime } from '../../../core/ui/date-format';
import { StatusLabel } from '../../../core/ui/labels';
import { ACTIVE_OPTIONS, tagCell, textCell } from '../../referentials/shared/cells';
import { ReferentialConfig, RowCommand, CardView } from '../../referentials/shared/referential-config';
import { ReferentialListPage } from '../../referentials/shared/referential-list-page';
import { UserForm } from './user-form';

type UserState = 'SUPPRIME' | 'VERROUILLE' | 'ACTIF' | 'INACTIF';

export const USER_STATE: Record<UserState, StatusLabel> = {
  SUPPRIME: { label: 'Supprimé', tone: 'danger' },
  VERROUILLE: { label: 'Verrouillé', tone: 'warning' },
  ACTIF: { label: 'Actif', tone: 'success' },
  INACTIF: { label: 'Inactif', tone: 'neutral' },
};

export function isLocked(user: User, now = new Date()): boolean {
  return user.verrouilleJusquA !== null && new Date(user.verrouilleJusquA) > now;
}

export function userState(user: User, now = new Date()): UserState {
  if (user.deletedAt !== null) {
    return 'SUPPRIME';
  }
  if (isLocked(user, now)) {
    return 'VERROUILLE';
  }
  return user.actif ? 'ACTIF' : 'INACTIF';
}

const fullName = (user: User): string => `${user.prenom} ${user.nom}`;

const AGENT_ROLE = 'AGENT_INVENTAIRE';

function initials(user: User): string {
  const first = user.prenom.trim().charAt(0);
  const last = user.nom.trim().charAt(0);
  return `${first}${last}`.toUpperCase() || '?';
}

function inventoryLabel(count: number): string {
  return count > 1 ? 'biens inventoriés' : 'bien inventorié';
}

export function userCard(
  user: User,
  labelOf: (resource: 'services', id: string | null | undefined) => string,
): CardView {
  const agent = user.roles.some((role) => role.code === AGENT_ROLE);
  const connection = formatDateTime(user.derniereConnexion);
  return {
    title: fullName(user),
    subtitle: user.email,
    initials: initials(user),
    status: USER_STATE[userState(user)],
    chips: user.roles.map((role) => role.libelle),
    fields: [
      { label: 'Matricule', value: user.matricule?.trim() || '—' },
      { label: 'Service', value: labelOf('services', user.serviceId) || '—' },
      { label: 'Dernière connexion', value: connection || 'Jamais connecté' },
    ],
    ...(agent
      ? {
          stat: {
            value: user.biensInventories ?? 0,
            label: inventoryLabel(user.biensInventories ?? 0),
          },
        }
      : {}),
  };
}

const COMMANDS: RowCommand<User>[] = [
  {
    id: 'activer',
    icon: 'check_circle',
    label: 'Activer',
    permission: 'update',
    visible: (row) => !row.actif,
    run: (api, row) => firstValueFrom(api.post(`/users/${row.id}/activer`, {})),
    success: (row) => `${fullName(row)} est activé`,
  },
  {
    id: 'desactiver',
    icon: 'block',
    label: 'Désactiver',
    permission: 'update',
    // L'API refuse de désactiver son propre compte : on ne propose pas l'action.
    visible: (row, actor) => row.actif && row.id !== actor.userId,
    confirm: (row) => ({
      title: 'Désactiver cet utilisateur ?',
      message: `${fullName(row)} ne pourra plus se connecter tant que le compte n\u2019est pas réactivé.`,
      confirmLabel: 'Désactiver',
      danger: true,
    }),
    run: (api, row) => firstValueFrom(api.post(`/users/${row.id}/desactiver`, {})),
    success: (row) => `${fullName(row)} est désactivé`,
  },
  {
    id: 'deverrouiller',
    icon: 'lock_open',
    label: 'Déverrouiller',
    permission: 'update',
    visible: (row) => isLocked(row),
    run: (api, row) => firstValueFrom(api.post(`/users/${row.id}/deverrouiller`, {})),
    success: (row) => `${fullName(row)} est déverrouillé`,
  },
];

export const USERS_CONFIG: ReferentialConfig<User> = {
  path: '/users',
  resource: 'users',
  title: 'Utilisateurs',
  subtitle: 'Comptes, rôles et sites accessibles.',
  singular: 'Utilisateur',
  feminine: false,
  describe: (item) => `l\u2019utilisateur ${fullName(item)}`,
  form: UserForm,
  drawerWidth: 480,
  softDeleted: (row) => row.deletedAt !== null,
  restorable: true,
  // L'API refuse de supprimer son propre compte.
  deletable: (row, actor) => row.id !== actor.userId,
  commands: COMMANDS,
  toCard: (row, labelOf) => userCard(row, labelOf),
  parents: [{ resource: 'services', id: (row) => row.serviceId }],
  filters: [
    { key: 'roleId', label: 'Rôle', options: (_values, lookups) => lookups.options('roles') },
    { key: 'siteId', label: 'Site', options: (_values, lookups) => lookups.options('sites') },
    { key: 'serviceId', label: 'Service', options: (_values, lookups) => lookups.options('services') },
    { key: 'actif', label: 'État', options: ACTIVE_OPTIONS },
    {
      key: 'inclureSupprimes',
      label: 'Suppressions',
      options: [{ value: 'true', label: 'Avec les supprimés' }],
      emptyLabel: 'Sans les supprimés',
    },
  ],
  columns: [
    { key: 'nom', label: 'Nom', sort: 'nom', cell: (row) => ({ text: fullName(row) }) },
    { key: 'email', label: 'E-mail', sort: 'email', cell: (row) => ({ text: row.email }) },
    { key: 'matricule', label: 'Matricule', sort: 'matricule', cell: (row) => textCell(row.matricule) },
    { key: 'service', label: 'Service', cell: (row, labelOf) => textCell(labelOf('services', row.serviceId)) },
    {
      key: 'roles',
      label: 'Rôles',
      cell: (row) => textCell(row.roles.map((role) => role.libelle).join(', ')),
    },
    {
      key: 'connexion',
      label: 'Dernière connexion',
      sort: 'derniereConnexion',
      cell: (row) => textCell(formatDateTime(row.derniereConnexion)),
    },
    { key: 'etat', label: 'État', cell: (row) => tagCell(USER_STATE, userState(row)) },
  ],
};

@Component({
  selector: 'app-users-page',
  imports: [ReferentialListPage],
  template: `<app-referential-list [config]="config" />`,
  styleUrl: '../../referentials/shared/page-host.css',
})
export class UsersPage {
  protected readonly config = USERS_CONFIG;
}
