import { User } from '../../../core/api/models/admin';
import { sameIds } from './user-form';
import { isLocked, userState } from './users-page';

const user = (patch: Partial<User> = {}): User => ({
  id: 'u1',
  matricule: null,
  nom: 'Nana',
  prenom: 'Christian',
  email: 'c@example.test',
  telephone: null,
  serviceId: null,
  actif: true,
  doitChangerMdp: false,
  derniereConnexion: null,
  tentativesEchec: 0,
  verrouilleJusquA: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  deletedAt: null,
  roles: [],
  ...patch,
});

describe('état d’un utilisateur', () => {
  const now = new Date('2026-06-01T12:00:00Z');

  it('distingue actif, inactif, verrouillé et supprimé', () => {
    expect(userState(user(), now)).toBe('ACTIF');
    expect(userState(user({ actif: false }), now)).toBe('INACTIF');
    expect(userState(user({ verrouilleJusquA: '2026-06-01T12:10:00Z' }), now)).toBe('VERROUILLE');
    expect(userState(user({ deletedAt: '2026-05-01T00:00:00Z' }), now)).toBe('SUPPRIME');
  });

  it('ignore un verrouillage échu', () => {
    expect(isLocked(user({ verrouilleJusquA: '2026-06-01T11:00:00Z' }), now)).toBe(false);
  });
});

describe('sameIds', () => {
  it('compare sans tenir compte de l’ordre', () => {
    expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameIds(['a'], ['a', 'b'])).toBe(false);
    expect(sameIds([], [])).toBe(true);
  });
});
