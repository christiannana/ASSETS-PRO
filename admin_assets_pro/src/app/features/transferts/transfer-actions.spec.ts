import { TransferStatus } from '../../core/api/models/transfers';
import { availableActions } from './transfer-actions';

const ALL = new Set([
  'transferts:update',
  'transferts:soumettre',
  'transferts:valider',
  'transferts:rejeter',
  'transferts:annuler',
  'transferts:executer',
  'transferts:delete',
]);

function actions(statut: TransferStatus, userId: string | null, permissions: Set<string> = ALL) {
  return availableActions({
    statut,
    demandeurId: 'u1',
    userId,
    has: (permission) => permissions.has(permission),
  });
}

describe('availableActions', () => {
  it('offre au brouillon : modifier, soumettre, annuler, supprimer', () => {
    expect(actions('BROUILLON', 'u1')).toEqual(['modifier', 'soumettre', 'annuler', 'supprimer']);
  });

  it('offre au transfert soumis : valider, rejeter, annuler (à un autre que le demandeur)', () => {
    expect(actions('SOUMIS', 'u2')).toEqual(['valider', 'rejeter', 'annuler']);
  });

  it('masque valider et rejeter au demandeur, même avec la permission', () => {
    expect(actions('SOUMIS', 'u1')).toEqual(['annuler']);
  });

  it('offre au transfert validé : exécuter, annuler', () => {
    expect(actions('VALIDE', 'u1')).toEqual(['executer', 'annuler']);
    expect(actions('VALIDE', 'u2')).toEqual(['executer', 'annuler']);
  });

  it('n’offre aucune action écrite sur un état terminal', () => {
    expect(actions('REJETE', 'u2')).toEqual([]);
    expect(actions('ANNULE', 'u2')).toEqual([]);
    expect(actions('EXECUTE', 'u2')).toEqual([]);
  });

  it('suit les permissions : un responsable ne peut ni exécuter ni supprimer', () => {
    const responsable = new Set([
      'transferts:update',
      'transferts:soumettre',
      'transferts:valider',
      'transferts:rejeter',
      'transferts:annuler',
    ]);
    expect(actions('BROUILLON', 'u1', responsable)).toEqual(['modifier', 'soumettre', 'annuler']);
    expect(actions('VALIDE', 'u2', responsable)).toEqual(['annuler']);
  });

  it('n’offre rien à un profil en lecture seule', () => {
    expect(actions('BROUILLON', 'u3', new Set())).toEqual([]);
    expect(actions('SOUMIS', 'u3', new Set())).toEqual([]);
  });
});
