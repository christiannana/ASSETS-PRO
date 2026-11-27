import { AssetHistoryLine } from '../../core/api/models/assets';
import { describeHistory } from './asset-history-format';

const line = (patch: Partial<AssetHistoryLine>): AssetHistoryLine => ({
  id: 'h1',
  action: 'MODIFICATION',
  anciennesValeurs: null,
  nouvellesValeurs: null,
  champsModifies: null,
  referenceExterne: null,
  transfert: null,
  campagne: null,
  createdAt: '2026-03-01T10:00:00Z',
  utilisateur: null,
  libelles: {},
  ...patch,
});

describe('describeHistory', () => {
  it('résume une création en une phrase', () => {
    expect(describeHistory(line({ action: 'CREATION', nouvellesValeurs: { designation: 'Portable' } }))).toEqual([
      'Bien créé.',
    ]);
  });

  it('montre l’ancienne et la nouvelle valeur, énumérations traduites', () => {
    const lines = describeHistory(
      line({
        champsModifies: ['statut', 'designation'],
        anciennesValeurs: { statut: 'EN_STOCK', designation: 'A' },
        nouvellesValeurs: { statut: 'EN_SERVICE', designation: 'B' },
      }),
    );
    expect(lines).toEqual(['Statut : En stock → En service', 'Désignation : A → B']);
  });

  it('préfère le libellé déjà résolu par l’API à l’identifiant', () => {
    const lines = describeHistory(
      line({
        champsModifies: ['serviceId'],
        anciennesValeurs: { serviceId: null },
        nouvellesValeurs: { serviceId: '019a-b' },
        libelles: { serviceId: { anciennes: null, nouvelles: 'Comptabilité' } },
      }),
    );
    expect(lines).toEqual(['Service : — → Comptabilité']);
  });

  it('nomme le transfert et la campagne plutôt que de lister des champs', () => {
    expect(describeHistory(line({ action: 'TRANSFERT', transfert: { id: 't', reference: 'TRF-2026-0007' } }))).toEqual([
      'Transfert TRF-2026-0007',
    ]);
    expect(describeHistory(line({ action: 'INVENTAIRE', campagne: { id: 'c', code: 'INV-2026' } }))).toEqual([
      'Campagne d’inventaire INV-2026',
    ]);
  });
});
