import { PERMISSION_CATALOG } from './permissions.catalog';
import { ROLE_MATRIX } from './roles.matrix';

export const ROLES_PERMISSIONS_DOC_PATH = 'docs/ROLES_PERMISSIONS.md';

/** Markdown of `docs/ROLES_PERMISSIONS.md`, generated from the seed catalog and matrix. */
export function renderRolesPermissionsDoc(): string {
  const header = `| Permission | Libellé | ${ROLE_MATRIX.map((role) => role.code).join(' | ')} |`;
  const separator = `| --- | --- | ${ROLE_MATRIX.map(() => ':---:').join(' | ')} |`;
  const grants = ROLE_MATRIX.map((role) => new Set(role.permissions));

  const sections: string[] = [];
  let currentModule = '';
  for (const permission of PERMISSION_CATALOG) {
    if (permission.module !== currentModule) {
      currentModule = permission.module;
      sections.push(
        `| **${currentModule}** | | ${ROLE_MATRIX.map(() => '').join(' | ')} |`,
      );
    }
    const cells = grants.map((granted) =>
      granted.has(permission.code) ? '✔' : '',
    );
    sections.push(
      `| \`${permission.code}\` | ${permission.libelle} | ${cells.join(' | ')} |`,
    );
  }

  const roles = ROLE_MATRIX.map(
    (role) =>
      `- **${role.code}** (${role.libelle}, ${role.permissions.length} permissions) : ${role.description}`,
  );

  return [
    '# Matrice rôles × permissions',
    '',
    '> Fichier généré par `npm run docs:roles` à partir de `src/database/seeds/permissions.catalog.ts`',
    '> et `src/database/seeds/roles.matrix.ts`. Un test unitaire vérifie qu’il est à jour.',
    '',
    '## Principes',
    '',
    '- Une permission a la forme `ressource:action`, la ressource étant le premier segment de la route (`/biens/...` → `biens:*`).',
    '- Chaque ressource CRUD dispose de `read`, `create`, `update`, `delete` et `restore`, plus ses actions spécifiques (section 6 de la spécification).',
    '- Les permissions effectives d’un utilisateur sont l’**union** des permissions de ses rôles.',
    '- `ADMIN` dispose toujours de **toutes** les permissions : le guard l’autorise sans consulter la matrice et `PUT /roles/:id/permissions` est refusé pour ce rôle.',
    '- Les rôles initiaux sont des rôles **système** (non supprimables). Leurs permissions restent modifiables par un administrateur (sauf `ADMIN`) ; le seed ne réécrit jamais ces modifications et n’attribue, lors d’une nouvelle exécution, que les permissions nouvellement créées.',
    '- Filtrage par site : un utilisateur non administrateur ne voit que les données des sites qui lui sont affectés (`users_sites`).',
    '',
    '## Rôles initiaux',
    '',
    ...roles,
    '',
    `## Matrice (${PERMISSION_CATALOG.length} permissions)`,
    '',
    header,
    separator,
    ...sections,
    '',
  ].join('\n');
}
