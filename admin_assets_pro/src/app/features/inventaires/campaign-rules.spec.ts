import { CampaignStatus, LineStatus } from '../../core/api/models/inventories';
import {
  availableActions,
  canApplyLine,
  canAttachDocument,
  canDetachDocument,
  canEditAgents,
  canEditIdentity,
  canEditScopes,
  canScan,
  canTreatGaps,
  canValidateLine,
  isGap,
} from './campaign-rules';

const ALL = new Set([
  'campagnes-inventaire:update',
  'campagnes-inventaire:demarrer',
  'campagnes-inventaire:cloturer',
  'campagnes-inventaire:delete',
]);

function actions(statut: CampaignStatus, permissions: Set<string> = ALL) {
  return availableActions({ statut, has: (permission) => permissions.has(permission) });
}

describe('availableActions', () => {
  it('offre à une campagne planifiée : modifier, démarrer, annuler, supprimer', () => {
    expect(actions('PLANIFIEE')).toEqual(['modifier', 'demarrer', 'annuler', 'supprimer']);
  });

  it('offre à une campagne en cours : modifier, clôturer, annuler', () => {
    expect(actions('EN_COURS')).toEqual(['modifier', 'cloturer', 'annuler']);
  });

  it('n’offre rien à une campagne clôturée, et seulement « supprimer » à une campagne annulée', () => {
    expect(actions('CLOTUREE')).toEqual([]);
    expect(actions('ANNULEE')).toEqual(['supprimer']);
  });

  it('respecte les permissions : démarrer sans « update »', () => {
    expect(actions('PLANIFIEE', new Set(['campagnes-inventaire:demarrer']))).toEqual(['demarrer']);
  });

  it('n’offre rien en lecture seule', () => {
    expect(actions('PLANIFIEE', new Set())).toEqual([]);
    expect(actions('EN_COURS', new Set())).toEqual([]);
  });
});

describe('règles par statut', () => {
  it('ne scanne que pendant la campagne', () => {
    expect(canScan('EN_COURS')).toBe(true);
    expect(canScan('PLANIFIEE')).toBe(false);
    expect(canScan('CLOTUREE')).toBe(false);
  });

  it('traite les écarts pendant et après la campagne, pas si elle est annulée', () => {
    expect(canTreatGaps('EN_COURS')).toBe(true);
    expect(canTreatGaps('CLOTUREE')).toBe(true);
    expect(canTreatGaps('ANNULEE')).toBe(false);
    expect(canTreatGaps('PLANIFIEE')).toBe(false);
  });

  it('ne change le périmètre qu’avant le démarrage, mais les agents jusqu’à la fin', () => {
    expect(canEditScopes('PLANIFIEE')).toBe(true);
    expect(canEditScopes('EN_COURS')).toBe(false);
    expect(canEditAgents('EN_COURS')).toBe(true);
    expect(canEditAgents('CLOTUREE')).toBe(false);
  });

  it('fige le libellé et les dates de début une fois la campagne démarrée', () => {
    expect(canEditIdentity('PLANIFIEE')).toBe(true);
    expect(canEditIdentity('EN_COURS')).toBe(false);
  });

  it('accepte des documents sauf si la campagne est annulée, et les retire tant qu’elle est ouverte', () => {
    expect(canAttachDocument('CLOTUREE')).toBe(true);
    expect(canAttachDocument('ANNULEE')).toBe(false);
    expect(canDetachDocument('EN_COURS')).toBe(true);
    expect(canDetachDocument('CLOTUREE')).toBe(false);
    expect(canDetachDocument('ANNULEE')).toBe(false);
  });
});

describe('écarts', () => {
  function line(
    statutLigne: LineStatus,
    ecartValide = false,
    ecartAppliqueLe: string | null = null,
  ) {
    return { statutLigne, ecartValide, ecartAppliqueLe };
  }

  it('reconnaît les quatre statuts d’écart', () => {
    expect(isGap('DEPLACE')).toBe(true);
    expect(isGap('NON_TROUVE')).toBe(true);
    expect(isGap('SURPLUS')).toBe(true);
    expect(isGap('ETAT_DIFFERENT')).toBe(true);
    expect(isGap('TROUVE')).toBe(false);
    expect(isGap('A_VERIFIER')).toBe(false);
  });

  it('valide un écart non validé et non appliqué', () => {
    expect(canValidateLine(line('DEPLACE'))).toBe(true);
    expect(canValidateLine(line('DEPLACE', true))).toBe(false);
    expect(canValidateLine(line('DEPLACE', false, '2026-11-01T10:00:00Z'))).toBe(false);
    expect(canValidateLine(line('TROUVE'))).toBe(false);
  });

  it('n’applique qu’un écart validé et pas encore appliqué', () => {
    expect(canApplyLine(line('DEPLACE', true))).toBe(true);
    expect(canApplyLine(line('DEPLACE'))).toBe(false);
    expect(canApplyLine(line('DEPLACE', true, '2026-11-01T10:00:00Z'))).toBe(false);
    expect(canApplyLine(line('TROUVE', true))).toBe(false);
  });
});
