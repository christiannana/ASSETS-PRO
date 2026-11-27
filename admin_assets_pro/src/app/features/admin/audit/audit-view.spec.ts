import { entryFixture } from './audit-fixtures';
import { auditQuery, authorName, describeAudit } from './audit-view';

describe('audit-view', () => {
  it('n’envoie que les filtres renseignés, jamais search ni sort', () => {
    expect(
      auditQuery({ bienId: 'b1', userId: '', action: 'SORTIE', du: '2026-01-01', au: '' }, 2, 50),
    ).toEqual({
      page: 2,
      limit: 50,
      bienId: 'b1',
      action: 'SORTIE',
      du: '2026-01-01',
    });
  });

  it('résume une modification et une création', () => {
    expect(describeAudit(entryFixture())).toEqual(['Statut : EN_STOCK → EN_SERVICE']);
    expect(describeAudit(entryFixture({ action: 'CREATION', champsModifies: null }))).toEqual([
      'Bien créé.',
    ]);
  });

  it('nomme l’auteur, ou Système s’il est absent', () => {
    expect(authorName(entryFixture())).toBe('Awa Mballa');
    expect(authorName(entryFixture({ utilisateur: null }))).toBe('Système');
  });
});
