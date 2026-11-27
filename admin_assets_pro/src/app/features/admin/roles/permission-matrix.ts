import { Permission } from '../../../core/api/models/admin';

export interface MatrixRow {
  /** Préfixe du code : `sites` pour `sites:read`. */
  resource: string;
  label: string;
  /** Permission par action ; absente quand la ressource n'a pas cette action. */
  cells: Record<string, Permission | undefined>;
}

export interface MatrixColumn {
  action: string;
  label: string;
}

export interface Matrix {
  columns: MatrixColumn[];
  rows: MatrixRow[];
}

const ACTION_ORDER = ['read', 'create', 'update', 'delete', 'restore'];

function splitCode(code: string): { resource: string; action: string } {
  const index = code.indexOf(':');
  return index < 0
    ? { resource: code, action: '' }
    : { resource: code.slice(0, index), action: code.slice(index + 1) };
}

/** « Sites : lecture » : la partie après les deux-points est le libellé de l'action. */
function splitLabel(label: string): { resource: string; action: string } {
  const index = label.indexOf(' : ');
  return index < 0
    ? { resource: label, action: label }
    : { resource: label.slice(0, index), action: label.slice(index + 3) };
}

const capitalize = (text: string): string => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/**
 * Construit la matrice ressource × action à partir de `GET /permissions`.
 * Aucune liste de ressources n'est écrite en dur : ce que l'API expose s'affiche.
 */
export function buildMatrix(permissions: readonly Permission[]): Matrix {
  const rows = new Map<string, MatrixRow>();
  const columns = new Map<string, MatrixColumn>();

  for (const permission of permissions) {
    const { resource, action } = splitCode(permission.code);
    const { resource: resourceLabel, action: actionLabel } = splitLabel(permission.libelle);

    let row = rows.get(resource);
    if (!row) {
      row = { resource, label: capitalize(resourceLabel), cells: {} };
      rows.set(resource, row);
    }
    row.cells[action] = permission;

    if (!columns.has(action)) {
      columns.set(action, { action, label: capitalize(actionLabel) });
    }
  }

  const rank = (action: string): number => {
    const index = ACTION_ORDER.indexOf(action);
    return index < 0 ? ACTION_ORDER.length : index;
  };

  return {
    columns: [...columns.values()].sort(
      (left, right) => rank(left.action) - rank(right.action) || left.label.localeCompare(right.label, 'fr'),
    ),
    rows: [...rows.values()].sort((left, right) => left.label.localeCompare(right.label, 'fr')),
  };
}
