import { Permission } from '../../../core/api/models/admin';
import { buildMatrix } from './permission-matrix';

const permission = (code: string, libelle: string): Permission => ({ id: `id-${code}`, code, libelle, module: 'm' });

describe('buildMatrix', () => {
  const matrix = buildMatrix([
    permission('sites:delete', 'Sites : suppression'),
    permission('sites:read', 'Sites : lecture'),
    permission('users:read', 'Utilisateurs : lecture'),
    permission('users:restore', 'Utilisateurs : restauration'),
    permission('assets:sortir', 'Biens : sortie'),
  ]);

  it('regroupe une ligne par ressource, triée par libellé', () => {
    expect(matrix.rows.map((row) => row.label)).toEqual(['Biens', 'Sites', 'Utilisateurs']);
  });

  it('ordonne les colonnes : actions usuelles d’abord, les autres ensuite', () => {
    expect(matrix.columns.map((column) => column.action)).toEqual(['read', 'delete', 'restore', 'sortir']);
    expect(matrix.columns.map((column) => column.label)).toEqual(['Lecture', 'Suppression', 'Restauration', 'Sortie']);
  });

  it('laisse vide une case dont l’action n’existe pas pour la ressource', () => {
    const sites = matrix.rows.find((row) => row.resource === 'sites');
    expect(sites?.cells['read']?.id).toBe('id-sites:read');
    expect(sites?.cells['restore']).toBeUndefined();
  });

  it('retourne une matrice vide sans permission', () => {
    expect(buildMatrix([])).toEqual({ columns: [], rows: [] });
  });
});
