import {
  TransferStatus,
  TransferType,
} from '../../modules/transfers/enums/transfer.enums';
import {
  applyTransfer,
  AssetHolding,
  canAttachDocument,
  canDetachDocument,
  canTransition,
  changedHoldingFields,
  commonValue,
  destinationError,
  executionParameters,
  holdingDrift,
  isDeletableStatus,
  targetStatus,
  TransferAction,
  TransferDestination,
  transferHasEffect,
  transitionError,
} from './transfer-rules';

const ACTIONS: TransferAction[] = [
  'soumettre',
  'valider',
  'rejeter',
  'annuler',
  'executer',
];

const STATUSES = Object.values(TransferStatus);

const ALLOWED: Record<TransferAction, TransferStatus[]> = {
  soumettre: [TransferStatus.BROUILLON],
  valider: [TransferStatus.SOUMIS],
  rejeter: [TransferStatus.SOUMIS],
  annuler: [
    TransferStatus.BROUILLON,
    TransferStatus.SOUMIS,
    TransferStatus.VALIDE,
  ],
  executer: [TransferStatus.VALIDE],
};

const HOLDING: AssetHolding = {
  emplacementId: 'place-1',
  serviceId: 'service-1',
  responsableId: 'user-1',
};

const NONE = { emplacementId: null, serviceId: null, responsableId: null };

describe('transitions de transfert', () => {
  it.each(ACTIONS)(
    'l’action « %s » n’est autorisée que depuis les statuts prévus',
    (action) => {
      for (const status of STATUSES) {
        const allowed = ALLOWED[action].includes(status);
        expect(canTransition(status, action)).toBe(allowed);
        if (allowed) {
          expect(transitionError(status, action)).toBeNull();
        } else {
          const message = transitionError(status, action);
          expect(message).toContain(status);
          expect(message).toContain(ALLOWED[action][0]);
        }
      }
    },
  );

  it('mène au bon statut', () => {
    expect(targetStatus('soumettre')).toBe(TransferStatus.SOUMIS);
    expect(targetStatus('valider')).toBe(TransferStatus.VALIDE);
    expect(targetStatus('rejeter')).toBe(TransferStatus.REJETE);
    expect(targetStatus('annuler')).toBe(TransferStatus.ANNULE);
    expect(targetStatus('executer')).toBe(TransferStatus.EXECUTE);
  });

  it('REJETE, ANNULE et EXECUTE sont terminaux', () => {
    for (const status of [
      TransferStatus.REJETE,
      TransferStatus.ANNULE,
      TransferStatus.EXECUTE,
    ]) {
      for (const action of ACTIONS) {
        expect(canTransition(status, action)).toBe(false);
      }
    }
  });

  it('ne supprime que brouillons, rejetés et annulés', () => {
    const deletable = STATUSES.filter(isDeletableStatus);
    expect(deletable.sort()).toEqual(
      [
        TransferStatus.BROUILLON,
        TransferStatus.REJETE,
        TransferStatus.ANNULE,
      ].sort(),
    );
  });

  it('fige les pièces jointes après exécution ou annulation', () => {
    expect(canAttachDocument(TransferStatus.ANNULE)).toBe(false);
    expect(canAttachDocument(TransferStatus.EXECUTE)).toBe(true);
    expect(canDetachDocument(TransferStatus.EXECUTE)).toBe(false);
    expect(canDetachDocument(TransferStatus.ANNULE)).toBe(false);
    expect(canDetachDocument(TransferStatus.VALIDE)).toBe(true);
  });
});

describe('destination selon le type', () => {
  it('un TRANSFERT exige un emplacement', () => {
    expect(destinationError(TransferType.TRANSFERT, NONE)).toContain(
      'emplacement',
    );
    expect(
      destinationError(TransferType.TRANSFERT, {
        ...NONE,
        emplacementId: 'place-2',
      }),
    ).toBeNull();
  });

  it('une AFFECTATION exige un responsable', () => {
    expect(
      destinationError(TransferType.AFFECTATION, {
        ...NONE,
        emplacementId: 'place-2',
      }),
    ).toContain('responsable');
    expect(
      destinationError(TransferType.AFFECTATION, {
        ...NONE,
        responsableId: 'user-2',
      }),
    ).toBeNull();
  });

  it('un RETOUR exige un emplacement et refuse un responsable', () => {
    expect(destinationError(TransferType.RETOUR, NONE)).toContain(
      'emplacement',
    );
    expect(
      destinationError(TransferType.RETOUR, {
        emplacementId: 'place-2',
        serviceId: null,
        responsableId: 'user-2',
      }),
    ).toContain('responsable');
    expect(
      destinationError(TransferType.RETOUR, {
        emplacementId: 'place-2',
        serviceId: 'service-2',
        responsableId: null,
      }),
    ).toBeNull();
  });
});

describe('effet d’un transfert', () => {
  it('une destination vide laisse la valeur inchangée', () => {
    const next = applyTransfer(
      TransferType.TRANSFERT,
      { ...NONE, emplacementId: 'place-2' },
      HOLDING,
    );
    expect(next).toEqual({
      emplacementId: 'place-2',
      serviceId: 'service-1',
      responsableId: 'user-1',
    });
  });

  it('une affectation ne change que ce qui est fourni', () => {
    const next = applyTransfer(
      TransferType.AFFECTATION,
      { ...NONE, responsableId: 'user-2', serviceId: 'service-2' },
      HOLDING,
    );
    expect(next).toEqual({
      emplacementId: 'place-1',
      serviceId: 'service-2',
      responsableId: 'user-2',
    });
  });

  it('un retour remet le responsable à null', () => {
    const next = applyTransfer(
      TransferType.RETOUR,
      { ...NONE, emplacementId: 'depot' },
      HOLDING,
    );
    expect(next).toEqual({
      emplacementId: 'depot',
      serviceId: 'service-1',
      responsableId: null,
    });
    expect(changedHoldingFields(HOLDING, next)).toEqual([
      'emplacementId',
      'responsableId',
    ]);
  });

  it('détecte un transfert sans effet', () => {
    const destination = { ...NONE, emplacementId: 'place-1' };
    expect(
      transferHasEffect(TransferType.TRANSFERT, destination, [HOLDING]),
    ).toBe(false);
    expect(
      transferHasEffect(TransferType.TRANSFERT, destination, [
        HOLDING,
        { ...HOLDING, emplacementId: 'place-9' },
      ]),
    ).toBe(true);
  });

  it('un retour d’un bien déjà sans responsable et au dépôt est sans effet', () => {
    const atDepot = { ...HOLDING, emplacementId: 'depot', responsableId: null };
    expect(
      transferHasEffect(
        TransferType.RETOUR,
        { ...NONE, emplacementId: 'depot' },
        [atDepot],
      ),
    ).toBe(false);
  });

  it('les paramètres d’exécution reproduisent applyTransfer', () => {
    const cases: [TransferType, TransferDestination][] = [
      [TransferType.TRANSFERT, { ...NONE, emplacementId: 'place-2' }],
      [
        TransferType.TRANSFERT,
        {
          emplacementId: 'place-2',
          serviceId: 'service-2',
          responsableId: 'user-2',
        },
      ],
      [TransferType.AFFECTATION, { ...NONE, responsableId: 'user-2' }],
      [TransferType.RETOUR, { ...NONE, emplacementId: 'depot' }],
    ];
    for (const [type, destination] of cases) {
      const params = executionParameters(type, destination);
      const viaSql: AssetHolding = {
        emplacementId: params.emplacementId ?? HOLDING.emplacementId,
        serviceId: params.serviceId ?? HOLDING.serviceId,
        responsableId: params.clearResponsable
          ? null
          : (params.responsableId ?? HOLDING.responsableId),
      };
      expect(viaSql).toEqual(applyTransfer(type, destination, HOLDING));
    }
  });
});

describe('dérive entre l’instantané et le bien', () => {
  it('ne signale rien quand le bien n’a pas bougé', () => {
    expect(holdingDrift(HOLDING, { ...HOLDING })).toEqual([]);
  });

  it('liste les champs qui ont changé depuis la demande', () => {
    expect(
      holdingDrift(HOLDING, {
        ...HOLDING,
        emplacementId: 'place-9',
        responsableId: null,
      }),
    ).toEqual(['emplacementId', 'responsableId']);
  });
});

describe('service source de l’en-tête', () => {
  it('retient le service commun à tous les biens', () => {
    expect(commonValue(['s1', 's1', 's1'])).toBe('s1');
  });

  it('est nul quand les services diffèrent, manquent ou que la liste est vide', () => {
    expect(commonValue(['s1', 's2'])).toBeNull();
    expect(commonValue(['s1', null])).toBeNull();
    expect(commonValue([null, null])).toBeNull();
    expect(commonValue([])).toBeNull();
  });
});
