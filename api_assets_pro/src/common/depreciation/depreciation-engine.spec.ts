import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppliedDepreciationMethod } from '../enums/depreciation-method.enum';
import {
  absenceReason,
  buildPlan,
  PlanInput,
  planLineFor,
} from './depreciation-engine';
import { DepreciationParameterError } from './depreciation-params';

const LINEAR = AppliedDepreciationMethod.LINEAIRE;
const DEGRESSIVE = AppliedDepreciationMethod.DEGRESSIF;

function input(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    acquisitionValue: '12000.00',
    residualValue: '0.00',
    startDate: '2026-01-01',
    durationMonths: 36,
    method: LINEAR,
    prorata: 'MOIS',
    ...overrides,
  };
}

function dotations(plan: ReturnType<typeof buildPlan>): string[] {
  return plan.lines.map((line) => line.dotation);
}

describe('buildPlan — linéaire prorata MOIS', () => {
  it('12 000 sur 36 mois mis en service le 15 avril : 3 000, 4 000, 4 000, 1 000', () => {
    const plan = buildPlan(input({ startDate: '2026-04-15' }));
    expect(plan.lines.map((l) => l.exercice)).toEqual([2026, 2027, 2028, 2029]);
    expect(dotations(plan)).toEqual([
      '3000.00',
      '4000.00',
      '4000.00',
      '1000.00',
    ]);
    expect(plan.lines.map((l) => l.cumulAmortissements)).toEqual([
      '3000.00',
      '7000.00',
      '11000.00',
      '12000.00',
    ]);
    expect(plan.lines.map((l) => l.valeurNetteComptable)).toEqual([
      '9000.00',
      '5000.00',
      '1000.00',
      '0.00',
    ]);
    // The start month is counted entire.
    expect(plan.lines[0].dateDebutPeriode).toBe('2026-04-01');
    expect(plan.lines[0].dateFinPeriode).toBe('2026-12-31');
    expect(plan.lines[3].dateDebutPeriode).toBe('2029-01-01');
    expect(plan.lines[3].dateFinPeriode).toBe('2029-03-31');
    expect(plan.lines.every((l) => l.mode === LINEAR)).toBe(true);
    expect(plan.premierExercice).toBe(2026);
    expect(plan.dernierExercice).toBe(2029);
    expect(plan.sortie).toBe(false);
  });

  it('mise en service le 1er janvier : trois annuités pleines', () => {
    const plan = buildPlan(input());
    expect(dotations(plan)).toEqual(['4000.00', '4000.00', '4000.00']);
  });

  it('une durée qui n’est pas un multiple de 12 : 30 mois depuis janvier', () => {
    const plan = buildPlan(input({ durationMonths: 30 }));
    // 12 000 × 12 / 30 = 4 800 per year, last half year = 2 400.
    expect(dotations(plan)).toEqual(['4800.00', '4800.00', '2400.00']);
  });

  it('une durée inférieure à un an tient sur un seul exercice', () => {
    const plan = buildPlan(input({ durationMonths: 6 }));
    expect(dotations(plan)).toEqual(['12000.00']);
  });

  it('une durée inférieure à un an à cheval sur deux exercices', () => {
    const plan = buildPlan(
      input({ durationMonths: 6, startDate: '2026-10-05' }),
    );
    expect(dotations(plan)).toEqual(['6000.00', '6000.00']);
  });

  it('la valeur résiduelle n’est jamais amortie', () => {
    const plan = buildPlan(
      input({
        acquisitionValue: '10000.00',
        residualValue: '1000.00',
        durationMonths: 24,
      }),
    );
    expect(dotations(plan)).toEqual(['4500.00', '4500.00']);
    expect(plan.lines.map((l) => l.baseAmortissable)).toEqual([
      '9000.00',
      '9000.00',
    ]);
    expect(plan.lines.map((l) => l.valeurNetteComptable)).toEqual([
      '5500.00',
      '1000.00',
    ]);
  });

  it('arrondi à 2 décimales : la dernière annuité absorbe l’écart', () => {
    const plan = buildPlan(input({ acquisitionValue: '10000.00' }));
    expect(dotations(plan)).toEqual(['3333.33', '3333.33', '3333.34']);
  });

  it('arrondi demi-supérieur exact (5,005 → 5,01)', () => {
    const plan = buildPlan(
      input({ acquisitionValue: '10.01', durationMonths: 24 }),
    );
    expect(dotations(plan)).toEqual(['5.01', '5.00']);
  });

  it('valeur résiduelle égale à la valeur d’acquisition : rien à amortir', () => {
    const plan = buildPlan(
      input({ acquisitionValue: '500.00', residualValue: '500.00' }),
    );
    expect(plan.lines).toEqual([]);
    expect(absenceReason(plan, 2027)).toBe('TOTALEMENT_AMORTI');
  });
});

describe('buildPlan — linéaire prorata JOUR', () => {
  it('la première année au jour près (2027 : 184/365), année bissextile pleine ensuite', () => {
    const plan = buildPlan(input({ prorata: 'JOUR', startDate: '2027-07-01' }));
    // 4 000 × 184 / 365 = 2 016,438… ; 2028 and 2029 full years ; remainder 1 983,56.
    expect(dotations(plan)).toEqual([
      '2016.44',
      '4000.00',
      '4000.00',
      '1983.56',
    ]);
    expect(plan.lines[0].dateDebutPeriode).toBe('2027-07-01');
    expect(plan.lines[3].dateFinPeriode).toBe('2030-06-30');
  });

  it('première année bissextile (2028 : 184/366)', () => {
    const plan = buildPlan(input({ prorata: 'JOUR', startDate: '2028-07-01' }));
    // 4 000 × 184 / 366 = 2 010,928… ; remainder 1 989,07.
    expect(dotations(plan)).toEqual([
      '2010.93',
      '4000.00',
      '4000.00',
      '1989.07',
    ]);
    expect(plan.lines[3].dateFinPeriode).toBe('2031-06-30');
  });

  it('mise en service le 1er janvier : mêmes annuités pleines que MOIS', () => {
    const plan = buildPlan(input({ prorata: 'JOUR' }));
    expect(dotations(plan)).toEqual(['4000.00', '4000.00', '4000.00']);
    expect(plan.lines[2].dateFinPeriode).toBe('2028-12-31');
  });
});

describe('buildPlan — dégressif', () => {
  const degressive = (overrides: Partial<PlanInput> = {}) =>
    input({
      acquisitionValue: '10000.00',
      durationMonths: 60,
      method: DEGRESSIVE,
      coefficient: '1.75',
      startDate: '2026-01-10',
      ...overrides,
    });

  it('5 ans, coefficient 1,75 : tranches dégressives puis bascule en linéaire', () => {
    const plan = buildPlan(degressive());
    // Rate 35 %: 3 500, 2 275, 1 478,75 ; at year 4 the linear annuity of the
    // remainder (2 746,25 / 2 = 1 373,125) beats 35 % (961,19) → linear.
    expect(dotations(plan)).toEqual([
      '3500.00',
      '2275.00',
      '1478.75',
      '1373.13',
      '1373.12',
    ]);
    expect(plan.lines[4].cumulAmortissements).toBe('10000.00');
    expect(plan.lines[4].valeurNetteComptable).toBe('0.00');
    expect(plan.lines.every((l) => l.mode === DEGRESSIVE)).toBe(true);
  });

  it('première année prorata MOIS (juillet) puis bascule', () => {
    const plan = buildPlan(degressive({ startDate: '2026-07-01' }));
    expect(plan.lines.map((l) => l.exercice)).toEqual([
      2026, 2027, 2028, 2029, 2030, 2031,
    ]);
    expect(dotations(plan)).toEqual([
      '1750.00',
      '2887.50',
      '1876.88',
      '1394.25',
      '1394.25',
      '697.12',
    ]);
    expect(plan.lines[5].cumulAmortissements).toBe('10000.00');
  });

  it('coefficient propre au bien (2)', () => {
    const plan = buildPlan(degressive({ coefficient: '2' }));
    expect(dotations(plan)).toEqual([
      '4000.00',
      '2400.00',
      '1440.00',
      '1080.00',
      '1080.00',
    ]);
  });

  it('coefficient 1 (durée de moins de 3 ans) : identique au linéaire', () => {
    const plan = buildPlan(
      degressive({
        acquisitionValue: '12000.00',
        durationMonths: 24,
        coefficient: '1',
      }),
    );
    expect(dotations(plan)).toEqual(['6000.00', '6000.00']);
  });

  it('dégressif avec valeur résiduelle : la base est la valeur amortissable', () => {
    const plan = buildPlan(
      degressive({ acquisitionValue: '11000.00', residualValue: '1000.00' }),
    );
    expect(dotations(plan)).toEqual([
      '3500.00',
      '2275.00',
      '1478.75',
      '1373.13',
      '1373.12',
    ]);
    expect(plan.lines[4].valeurNetteComptable).toBe('1000.00');
  });
});

describe('buildPlan — sortie, fin de vie, absence de ligne', () => {
  it('sortie en cours d’année (MOIS) : prorata sur le mois de sortie inclus, puis plus rien', () => {
    const plan = buildPlan(input({ exitDate: '2027-06-20' }));
    expect(dotations(plan)).toEqual(['4000.00', '2000.00']);
    expect(plan.lines[1].dateFinPeriode).toBe('2027-06-30');
    expect(plan.lines[1].cumulAmortissements).toBe('6000.00');
    expect(plan.lines[1].valeurNetteComptable).toBe('6000.00');
    expect(plan.sortie).toBe(true);
    expect(plan.dernierExercice).toBe(2027);
    expect(absenceReason(plan, 2028)).toBe('SORTI');
  });

  it('sortie en cours d’année (JOUR) : 181/365 jours', () => {
    const plan = buildPlan(input({ prorata: 'JOUR', exitDate: '2027-06-30' }));
    expect(dotations(plan)).toEqual(['4000.00', '1983.56']);
    expect(plan.lines[1].dateFinPeriode).toBe('2027-06-30');
  });

  it('sortie après la fin de vie : sans effet', () => {
    const plan = buildPlan(input({ exitDate: '2035-01-01' }));
    expect(plan.sortie).toBe(false);
    expect(dotations(plan)).toEqual(['4000.00', '4000.00', '4000.00']);
  });

  it('sortie avant la mise en service : aucune ligne', () => {
    const plan = buildPlan(
      input({ startDate: '2026-06-01', exitDate: '2026-03-01' }),
    );
    expect(plan.lines).toEqual([]);
    expect(absenceReason(plan, 2026)).toBe('SORTI');
    expect(absenceReason(plan, 2025)).toBe('AVANT_MISE_EN_SERVICE');
  });

  it('avant la mise en service et totalement amorti', () => {
    const plan = buildPlan(input({ startDate: '2026-04-15' }));
    expect(planLineFor(plan, 2025)).toBeNull();
    expect(absenceReason(plan, 2025)).toBe('AVANT_MISE_EN_SERVICE');
    expect(planLineFor(plan, 2028)?.dotation).toBe('4000.00');
    expect(planLineFor(plan, 2030)).toBeNull();
    expect(absenceReason(plan, 2030)).toBe('TOTALEMENT_AMORTI');
  });

  it('untilExercice : le plan s’arrête à l’exercice demandé, mêmes montants', () => {
    const full = buildPlan(input({ startDate: '2026-04-15' }));
    const partial = buildPlan(
      input({ startDate: '2026-04-15', untilExercice: 2027 }),
    );
    expect(partial.lines).toEqual(full.lines.slice(0, 2));
    expect(partial.dernierExercice).toBe(2029);
  });
});

describe('buildPlan — invariants', () => {
  const cases: Partial<PlanInput>[] = [];
  for (const prorata of ['MOIS', 'JOUR'] as const) {
    for (const durationMonths of [1, 5, 11, 12, 13, 29, 36, 60, 84, 100, 240]) {
      for (const startDate of ['2026-01-01', '2026-03-31', '2027-12-31']) {
        for (const method of [LINEAR, DEGRESSIVE]) {
          cases.push({
            prorata,
            durationMonths,
            startDate,
            method,
            coefficient: '1.75',
            acquisitionValue: '98765.43',
            residualValue: '1234.56',
          });
        }
      }
    }
  }

  it.each(cases.map((c, i) => [i, c] as const))(
    'cas %i : la somme des dotations vaut la base, la VNC reste ≥ résiduelle',
    (_index, overrides) => {
      const plan = buildPlan(input(overrides));
      expect(plan.lines.length).toBeGreaterThan(0);
      const sumCents = plan.lines.reduce(
        (sum, line) => sum + BigInt(line.dotation.replace('.', '')),
        0n,
      );
      expect(sumCents).toBe(9753087n); // 98 765,43 − 1 234,56
      const last = plan.lines[plan.lines.length - 1];
      expect(last.cumulAmortissements).toBe('97530.87');
      expect(last.valeurNetteComptable).toBe('1234.56');
      let previousCumul = 0n;
      for (const line of plan.lines) {
        const cumul = BigInt(line.cumulAmortissements.replace('.', ''));
        expect(BigInt(line.dotation.replace('.', ''))).toBeGreaterThanOrEqual(
          0n,
        );
        expect(cumul - previousCumul).toBe(
          BigInt(line.dotation.replace('.', '')),
        );
        previousCumul = cumul;
        expect(
          BigInt(line.valeurNetteComptable.replace('.', '')),
        ).toBeGreaterThanOrEqual(123456n);
      }
    },
  );
});

describe('buildPlan — paramètres invalides', () => {
  it.each([
    ['durée nulle', { durationMonths: 0 }],
    ['durée non entière', { durationMonths: 12.5 }],
    ['durée trop longue', { durationMonths: 1201 }],
    ['prorata inconnu', { prorata: 'SEMAINE' as never }],
    ['résiduelle > acquisition', { residualValue: '12000.01' }],
    ['valeur négative', { acquisitionValue: '-1.00' }],
    ['date invalide', { startDate: '2026-02-30' }],
    ['sortie invalide', { exitDate: '2026-13-01' }],
    ['dégressif sans coefficient', { method: DEGRESSIVE }],
    ['dégressif coefficient nul', { method: DEGRESSIVE, coefficient: '0' }],
    ['méthode inconnue', { method: 'AUTRE' as never }],
  ])('%s → DepreciationParameterError', (_label, overrides) => {
    expect(() => buildPlan(input(overrides))).toThrow(
      DepreciationParameterError,
    );
  });
});

describe('moteur — aucun calcul flottant sur les montants', () => {
  it('le fichier du moteur n’utilise ni parseFloat ni Number() ni toNumber', () => {
    const source = readFileSync(
      join(__dirname, 'depreciation-engine.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/parseFloat|toNumber\(|\bNumber\(/);
    expect(source).toMatch(/Decimal/);
  });
});
