import {
  AssetCondition,
  AssetStatus,
} from '../../modules/assets/enums/asset.enums';
import {
  CampaignRole,
  CampaignStatus,
  InventoryLineStatus,
} from '../../modules/inventory-campaigns/enums/inventory.enums';
import {
  agentShapeError,
  campaignDateError,
  CampaignAction,
  canAttachDocument,
  canDetachDocument,
  canReplaceAgents,
  canReplaceScopes,
  canScan,
  canTransition,
  canTreatGaps,
  computeLineStatus,
  coverageRate,
  gapChanges,
  gapHasEffect,
  headerEditError,
  INVENTORIED_ASSET_STATUSES,
  isDeletableStatus,
  isEffectlessGap,
  isGapStatus,
  scanAccess,
  scopeHierarchyError,
  scopeShapeError,
  targetStatus,
  transitionError,
} from './campaign-rules';

const ALL_STATUSES = Object.values(CampaignStatus);
const ACTIONS: CampaignAction[] = ['demarrer', 'cloturer', 'annuler'];

const ALLOWED: Record<CampaignAction, CampaignStatus[]> = {
  demarrer: [CampaignStatus.PLANIFIEE],
  cloturer: [CampaignStatus.EN_COURS],
  annuler: [CampaignStatus.PLANIFIEE, CampaignStatus.EN_COURS],
};

describe('campaign transitions', () => {
  it.each(
    ACTIONS.flatMap((action) =>
      ALL_STATUSES.map((status) => [action, status] as const),
    ),
  )('%s depuis %s', (action, status) => {
    const allowed = ALLOWED[action].includes(status);
    expect(canTransition(status, action)).toBe(allowed);
    const message = transitionError(status, action);
    if (allowed) {
      expect(message).toBeNull();
    } else {
      expect(message).toContain(status);
      for (const required of ALLOWED[action]) {
        expect(message).toContain(required);
      }
    }
  });

  it('donne le statut cible de chaque action', () => {
    expect(targetStatus('demarrer')).toBe(CampaignStatus.EN_COURS);
    expect(targetStatus('cloturer')).toBe(CampaignStatus.CLOTUREE);
    expect(targetStatus('annuler')).toBe(CampaignStatus.ANNULEE);
  });

  it('ne laisse rien partir d’une campagne clôturée ou annulée', () => {
    for (const status of [CampaignStatus.CLOTUREE, CampaignStatus.ANNULEE]) {
      for (const action of ACTIONS) {
        expect(canTransition(status, action)).toBe(false);
      }
    }
  });
});

describe('campaign status gates', () => {
  it('limite la suppression aux campagnes jamais lancées ou annulées', () => {
    expect(isDeletableStatus(CampaignStatus.PLANIFIEE)).toBe(true);
    expect(isDeletableStatus(CampaignStatus.ANNULEE)).toBe(true);
    expect(isDeletableStatus(CampaignStatus.EN_COURS)).toBe(false);
    expect(isDeletableStatus(CampaignStatus.CLOTUREE)).toBe(false);
  });

  it('autorise les périmètres seulement planifiés, les agents aussi en cours', () => {
    expect(ALL_STATUSES.filter(canReplaceScopes)).toEqual([
      CampaignStatus.PLANIFIEE,
    ]);
    expect(ALL_STATUSES.filter(canReplaceAgents)).toEqual([
      CampaignStatus.PLANIFIEE,
      CampaignStatus.EN_COURS,
    ]);
  });

  it('ne scanne que pendant la campagne', () => {
    expect(ALL_STATUSES.filter(canScan)).toEqual([CampaignStatus.EN_COURS]);
  });

  it('traite les écarts en cours et après la clôture', () => {
    expect(ALL_STATUSES.filter(canTreatGaps)).toEqual([
      CampaignStatus.EN_COURS,
      CampaignStatus.CLOTUREE,
    ]);
  });

  it('fige les pièces à la clôture et à l’annulation', () => {
    expect(ALL_STATUSES.filter(canAttachDocument)).toEqual([
      CampaignStatus.PLANIFIEE,
      CampaignStatus.EN_COURS,
      CampaignStatus.CLOTUREE,
    ]);
    expect(ALL_STATUSES.filter(canDetachDocument)).toEqual([
      CampaignStatus.PLANIFIEE,
      CampaignStatus.EN_COURS,
    ]);
  });

  it('limite la modification de l’en-tête d’une campagne en cours', () => {
    expect(headerEditError(CampaignStatus.PLANIFIEE, ['libelle'])).toBeNull();
    expect(
      headerEditError(CampaignStatus.EN_COURS, ['description', 'dateFin']),
    ).toBeNull();
    expect(
      headerEditError(CampaignStatus.EN_COURS, ['libelle', 'dateFin']),
    ).toContain('libelle');
    expect(headerEditError(CampaignStatus.CLOTUREE, ['description'])).toContain(
      'CLOTUREE',
    );
    expect(headerEditError(CampaignStatus.ANNULEE, [])).toContain('ANNULEE');
  });
});

describe('campaignDateError', () => {
  it('accepte une fin égale ou postérieure au début', () => {
    expect(campaignDateError('2026-03-01', '2026-03-01')).toBeNull();
    expect(campaignDateError('2026-03-01', '2026-03-31')).toBeNull();
  });

  it('refuse une fin antérieure et les dates invalides', () => {
    expect(campaignDateError('2026-03-02', '2026-03-01')).toContain('fin');
    expect(campaignDateError('2026-02-30', '2026-03-01')).toContain('début');
    expect(campaignDateError('2026-03-01', '01/04/2026')).toContain('fin');
  });
});

describe('computeLineStatus', () => {
  const base = {
    known: true,
    currentPlaceId: 'place-a',
    constatedPlaceId: 'place-a',
    currentCondition: AssetCondition.BON,
    constatedCondition: null,
  };

  it('classe un code inconnu en surplus, quoi qu’il arrive d’autre', () => {
    expect(
      computeLineStatus({
        ...base,
        known: false,
        constatedPlaceId: 'place-b',
        constatedCondition: AssetCondition.HORS_SERVICE,
      }),
    ).toBe(InventoryLineStatus.SURPLUS);
  });

  it('classe un bien vu ailleurs en déplacé, avant l’état', () => {
    expect(
      computeLineStatus({
        ...base,
        constatedPlaceId: 'place-b',
        constatedCondition: AssetCondition.DEFECTUEUX,
      }),
    ).toBe(InventoryLineStatus.DEPLACE);
  });

  it('classe un bien au bon endroit mais dans un autre état', () => {
    expect(
      computeLineStatus({
        ...base,
        constatedCondition: AssetCondition.DEFECTUEUX,
      }),
    ).toBe(InventoryLineStatus.ETAT_DIFFERENT);
  });

  it('classe trouvé quand l’état n’est pas relevé ou est identique', () => {
    expect(computeLineStatus(base)).toBe(InventoryLineStatus.TROUVE);
    expect(
      computeLineStatus({ ...base, constatedCondition: AssetCondition.BON }),
    ).toBe(InventoryLineStatus.TROUVE);
  });

  it('compare à l’emplacement actuel : un transfert pendant la campagne n’est pas un déplacement', () => {
    // The asset was at place-a at the start, then a transfer moved it to place-b.
    expect(
      computeLineStatus({
        ...base,
        currentPlaceId: 'place-b',
        constatedPlaceId: 'place-b',
      }),
    ).toBe(InventoryLineStatus.TROUVE);
  });

  it('classe déplacé un bien sans emplacement vu quelque part', () => {
    expect(computeLineStatus({ ...base, currentPlaceId: null })).toBe(
      InventoryLineStatus.DEPLACE,
    );
  });
});

describe('gaps', () => {
  const asset = { emplacementId: 'place-a', etat: AssetCondition.BON };

  it('reconnaît les statuts d’écart', () => {
    expect(Object.values(InventoryLineStatus).filter(isGapStatus)).toEqual([
      InventoryLineStatus.NON_TROUVE,
      InventoryLineStatus.DEPLACE,
      InventoryLineStatus.SURPLUS,
      InventoryLineStatus.ETAT_DIFFERENT,
    ]);
  });

  it('déplace le bien vers l’emplacement constaté', () => {
    expect(
      gapChanges(
        {
          statutLigne: InventoryLineStatus.DEPLACE,
          emplacementConstateId: 'place-b',
          etatConstate: null,
        },
        asset,
      ),
    ).toEqual({ emplacementId: 'place-b', etat: null });
  });

  it('applique aussi l’état d’un bien déplacé quand il diffère', () => {
    expect(
      gapChanges(
        {
          statutLigne: InventoryLineStatus.DEPLACE,
          emplacementConstateId: 'place-b',
          etatConstate: AssetCondition.USAGE,
        },
        asset,
      ),
    ).toEqual({ emplacementId: 'place-b', etat: AssetCondition.USAGE });
  });

  it('applique l’état constaté d’un écart d’état', () => {
    expect(
      gapChanges(
        {
          statutLigne: InventoryLineStatus.ETAT_DIFFERENT,
          emplacementConstateId: 'place-a',
          etatConstate: AssetCondition.DEFECTUEUX,
        },
        asset,
      ),
    ).toEqual({ emplacementId: null, etat: AssetCondition.DEFECTUEUX });
  });

  it('ne change rien quand le bien est déjà à jour', () => {
    const changes = gapChanges(
      {
        statutLigne: InventoryLineStatus.DEPLACE,
        emplacementConstateId: 'place-a',
        etatConstate: AssetCondition.BON,
      },
      asset,
    );
    expect(changes).toEqual({ emplacementId: null, etat: null });
    expect(gapHasEffect(changes)).toBe(false);
  });

  it('ne modifie jamais un bien pour un non trouvé ou un surplus', () => {
    for (const statutLigne of [
      InventoryLineStatus.NON_TROUVE,
      InventoryLineStatus.SURPLUS,
    ]) {
      expect(isEffectlessGap(statutLigne)).toBe(true);
      const changes = gapChanges(
        {
          statutLigne,
          emplacementConstateId: 'place-z',
          etatConstate: AssetCondition.HORS_SERVICE,
        },
        asset,
      );
      expect(gapHasEffect(changes)).toBe(false);
    }
    expect(isEffectlessGap(InventoryLineStatus.DEPLACE)).toBe(false);
  });
});

describe('coverageRate', () => {
  it('vaut 0 sans rien à inventorier', () => {
    expect(coverageRate(0, 0)).toBe(0);
    expect(coverageRate(0, 5)).toBe(0);
  });

  it('arrondit à deux décimales', () => {
    expect(coverageRate(3, 1)).toBe(33.33);
    expect(coverageRate(3, 2)).toBe(66.67);
    expect(coverageRate(8, 8)).toBe(100);
    expect(coverageRate(200, 1)).toBe(0.5);
  });
});

describe('inventoried statuses', () => {
  it('exclut les statuts terminaux', () => {
    expect(INVENTORIED_ASSET_STATUSES).toEqual([
      AssetStatus.EN_STOCK,
      AssetStatus.EN_SERVICE,
      AssetStatus.EN_MAINTENANCE,
    ]);
  });
});

describe('perimeters', () => {
  it('refuse un périmètre vide, une zone sans localisation et un doublon', () => {
    expect(scopeShapeError([])).toContain('au moins un');
    expect(scopeShapeError([{ siteId: 's1', zoneId: 'z1' }])).toContain(
      'localisation',
    );
    expect(scopeShapeError([{ siteId: 's1' }, { siteId: 's1' }])).toContain(
      'deux fois',
    );
    expect(
      scopeShapeError([
        { siteId: 's1', localisationId: null, zoneId: null },
        { siteId: 's1' },
      ]),
    ).toContain('deux fois');
  });

  it('accepte un site, une localisation et une zone', () => {
    expect(
      scopeShapeError([
        { siteId: 's1' },
        { siteId: 's2', localisationId: 'l1' },
        { siteId: 's2', localisationId: 'l1', zoneId: 'z1' },
      ]),
    ).toBeNull();
  });

  it('contrôle la hiérarchie site → localisation → zone', () => {
    const entry = { siteId: 's1', localisationId: 'l1', zoneId: 'z1' };
    expect(
      scopeHierarchyError(entry, {
        localisationSiteId: 's1',
        zoneLocalisationId: 'l1',
      }),
    ).toBeNull();
    expect(
      scopeHierarchyError(entry, {
        localisationSiteId: 's2',
        zoneLocalisationId: 'l1',
      }),
    ).toContain('localisation');
    expect(
      scopeHierarchyError(entry, {
        localisationSiteId: 's1',
        zoneLocalisationId: 'l9',
      }),
    ).toContain('zone');
    expect(
      scopeHierarchyError(
        { siteId: 's1' },
        { localisationSiteId: null, zoneLocalisationId: null },
      ),
    ).toBeNull();
  });
});

describe('agents', () => {
  it('refuse deux fois le même agent sur la même zone, pas sur deux zones', () => {
    const agent = (zoneId: string | null) => ({
      userId: 'u1',
      zoneId,
      roleCampagne: CampaignRole.AGENT,
    });
    expect(agentShapeError([agent('z1'), agent('z2')])).toBeNull();
    expect(agentShapeError([agent('z1'), agent('z1')])).toContain('deux fois');
    expect(agentShapeError([agent(null), agent(null)])).toContain('deux fois');
    expect(agentShapeError([])).toBeNull();
  });
});

describe('scanAccess', () => {
  const agentIn = (zoneId: string | null) => ({
    zoneId,
    roleCampagne: CampaignRole.AGENT,
  });

  it('laisse passer un gestionnaire de campagne sans affectation', () => {
    expect(scanAccess([], 'z9', true)).toEqual({ allowed: true });
  });

  it('refuse un agent non affecté', () => {
    expect(scanAccess([], 'z1', false)).toEqual({
      allowed: false,
      code: 'AGENT_NON_AFFECTE',
    });
  });

  it('ne limite pas un agent affecté à toute la campagne', () => {
    expect(scanAccess([agentIn(null)], 'z9', false)).toEqual({ allowed: true });
    expect(scanAccess([agentIn(null)], null, false)).toEqual({ allowed: true });
  });

  it('limite un agent à ses zones', () => {
    expect(scanAccess([agentIn('z1'), agentIn('z2')], 'z2', false)).toEqual({
      allowed: true,
    });
    expect(scanAccess([agentIn('z1')], 'z2', false)).toEqual({
      allowed: false,
      code: 'ZONE_NON_AFFECTEE',
    });
    expect(scanAccess([agentIn('z1')], null, false)).toEqual({
      allowed: false,
      code: 'ZONE_NON_AFFECTEE',
    });
  });

  it('ne limite pas un superviseur par zone', () => {
    expect(
      scanAccess(
        [{ zoneId: 'z1', roleCampagne: CampaignRole.SUPERVISEUR }],
        'z9',
        false,
      ),
    ).toEqual({ allowed: true });
  });
});
