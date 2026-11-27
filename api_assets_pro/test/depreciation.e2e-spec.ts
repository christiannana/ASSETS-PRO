import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { AuditService } from '../src/modules/audit/audit.service';
import { SettingsService } from '../src/modules/settings/settings.service';
import {
  API,
  bearer,
  createTestApp,
  expectNoSecrets,
  generatePassword,
  insertSite,
  loginWithPasswordChanged,
  resetAndSeed,
  roleIdByCode,
  TestApp,
  uniqueEmail,
} from './utils/security-fixtures';

interface Session {
  token: string;
  id: string;
}

interface AssetBody {
  id: string;
  version: number;
  codeBien: string;
}

interface Line {
  bienId: string;
  codeBien: string;
  action: string;
  dotation: number | null;
  cumulAmortissements: number | null;
  valeurNetteComptable: number | null;
  mode: string | null;
}

interface Ignored {
  bienId: string;
  codeBien: string | null;
  code: string;
}

interface CalcBody {
  exercice: number;
  simulation: boolean;
  calcules: number;
  inchanges: number;
  verrouilles: number;
  supprimes: number;
  nombreIgnores: number;
  ignores: Ignored[];
  ignoresTronque: boolean;
  totalDotation: number;
  totalCumul: number;
  totalVnc: number;
  lignes: Line[];
  tronque: boolean;
}

interface StoredRow {
  bienId: string;
  id: string;
  dotation: string;
  cumul: string;
  vnc: string;
  base: string;
  mode: string;
  debut: string;
  fin: string;
  verrouille: boolean;
  calculePar: string | null;
}

interface PlanItem {
  exercice: number;
  dotation: number | null;
  cumulAmortissements: number | null;
  valeurNetteComptable: number | null;
  dateDebutPeriode: string | null;
  dateFinPeriode: string | null;
  mode: string | null;
  statut: string;
  ecart: boolean;
  enregistre: { cumulAmortissements: number } | null;
}

interface ListBody {
  data: {
    id: string;
    bien: { id: string; codeBien: string };
    dotation: number;
    verrouille: boolean;
  }[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  totaux: {
    nombre: number;
    totalDotation: number;
    totalCumul: number;
    totalVnc: number;
    parCategorie: Group[];
    parCentreCout: Group[];
  };
}

interface Group {
  id: string | null;
  code: string | null;
  libelle: string | null;
  nombre: number;
  totalDotation: number;
  totalCumul: number;
  totalVnc: number;
}

describe('Amortissements — calcul, plan, liste, verrouillage (e2e)', () => {
  let harness: TestApp;
  let adminToken: string;
  let manager: Session;
  let limited: Session;
  let outsider: Session;
  let responsable: Session;
  let auditor: Session;
  let agent: Session;
  let siteA: string;
  let siteB: string;
  let placeA: string;
  let placeB: string;
  let cat1: string;
  let cat2: string;
  let catNon: string;
  let costCenter: string;
  let serial = 0;
  const suffix = randomBytes(2).toString('hex').toUpperCase();
  const tracked: string[] = [];

  let a1: AssetBody; // linéaire 12 000 / 36 mois, mise en service le 15/04/2022
  let a2: AssetBody; // dégressif 10 000 / 60 mois
  let a3: AssetBody; // linéaire avec résiduelle, 24 mois
  let a4: AssetBody; // non amortissable
  let a5: AssetBody; // durée et taux absents
  let a6: AssetBody; // mise en service en 2025
  let a7: AssetBody; // sorti le 20/06/2023
  let b1: AssetBody; // site B

  beforeAll(async () => {
    harness = await createTestApp();
    const admin = await resetAndSeed(harness.dataSource);
    const session = await loginWithPasswordChanged(
      harness.app,
      admin.email,
      admin.password,
    );
    adminToken = session.tokens.accessToken;

    siteA = await insertSite(harness.dataSource, `D7A${suffix}`);
    siteB = await insertSite(harness.dataSource, `D7B${suffix}`);
    placeA = await createPlace(siteA, 'A');
    placeB = await createPlace(siteB, 'B');
    cat1 = await createCategory('1', {
      dureeAmortissementDefautMois: 36,
      tauxDefaut: 20,
    });
    cat2 = await createCategory('2', {
      dureeAmortissementDefautMois: 60,
      tauxDefaut: 20,
      modeAmortissementDefaut: 'DEGRESSIF',
    });
    catNon = await createCategory('3', {
      amortissable: false,
      modeAmortissementDefaut: 'NON_AMORTISSABLE',
    });
    const center = await http(adminToken)
      .post(`${API}/centres-couts`)
      .send({ code: `CC${suffix}`, libelle: 'Centre de test' })
      .expect(201);
    costCenter = center.body.id as string;

    manager = await userSession('GESTIONNAIRE_PATRIMOINE', [siteA, siteB]);
    limited = await userSession('GESTIONNAIRE_PATRIMOINE', [siteA]);
    outsider = await userSession('GESTIONNAIRE_PATRIMOINE', [siteB]);
    responsable = await userSession('RESPONSABLE_SERVICE', [siteA]);
    auditor = await userSession('AUDITEUR', [siteA]);
    agent = await userSession('AGENT_INVENTAIRE', [siteA]);

    a1 = await createAsset({
      dateAcquisition: '2022-04-10',
      dateMiseEnService: '2022-04-15',
      valeurAcquisition: 12000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 36,
      centreCoutId: costCenter,
    });
    a2 = await createAsset({
      categorieId: cat2,
      dateAcquisition: '2022-01-10',
      valeurAcquisition: 10000,
      modeAmortissement: 'DEGRESSIF',
      dureeAmortissementMois: 60,
    });
    a3 = await createAsset({
      dateAcquisition: '2022-01-01',
      valeurAcquisition: 10000,
      valeurResiduelle: 1000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 24,
      centreCoutId: costCenter,
    });
    a4 = await createAsset({
      categorieId: catNon,
      dateAcquisition: '2022-01-01',
      valeurAcquisition: 800,
    });
    a5 = await createAsset({
      dateAcquisition: '2022-01-01',
      valeurAcquisition: 900,
      modeAmortissement: 'LINEAIRE',
    });
    await harness.dataSource.query(
      `UPDATE biens_immos
       SET duree_amortissement_mois = NULL, taux_amortissement = NULL
       WHERE id = $1`,
      [a5.id],
    );
    a6 = await createAsset({
      dateAcquisition: '2023-06-01',
      dateMiseEnService: '2025-03-01',
      valeurAcquisition: 5000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 36,
    });
    a7 = await createAsset({
      dateAcquisition: '2022-01-05',
      valeurAcquisition: 12000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 48,
    });
    await exitAsset(a7, '2023-06-20');
    b1 = await createAsset(
      {
        dateAcquisition: '2022-01-01',
        valeurAcquisition: 6000,
        modeAmortissement: 'LINEAIRE',
        dureeAmortissementMois: 36,
      },
      placeB,
    );
  });

  afterAll(async () => {
    await harness.app.close();
  });

  // ------------------------------------------------------------ validation

  it('refuse les corps et paramètres invalides', async () => {
    const url = `${API}/amortissements/calculer`;
    const send = (body: Record<string, unknown>) =>
      http(manager.token).post(url).send(body);
    await send({ exercice: 2024 }).expect(400);
    await send({ exercice: 2024, simulation: 'true' }).expect(400);
    await send({ simulation: true }).expect(400);
    await send({ exercice: 1899, simulation: true }).expect(400);
    await send({ exercice: 3000, simulation: true }).expect(400);
    await send({ exercice: '2024', simulation: true }).expect(400);
    await send({ exercice: 2024, simulation: true, extra: 1 }).expect(400);
    await send({ exercice: 2024, simulation: true, siteId: 'x' }).expect(400);
    await send({ exercice: 2024, simulation: true, bienIds: ['x'] }).expect(
      400,
    );
    await send({
      exercice: 2024,
      simulation: true,
      bienIds: [a1.id, a1.id],
    }).expect(400);
    const tooMany = Array.from(
      { length: 10_001 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    await send({ exercice: 2024, simulation: true, bienIds: tooMany }).expect(
      400,
    );

    const list = (query: Record<string, unknown>) =>
      http(manager.token).get(`${API}/amortissements`).query(query);
    await list({}).expect(400);
    await list({ exercice: 'abc' }).expect(400);
    await list({ exercice: 1800 }).expect(400);
    await list({ exercice: 2024, limit: 101 }).expect(400);
    await list({ exercice: 2024, verrouille: 'peut-etre' }).expect(400);
    await list({ exercice: 2024, siteId: 'x' }).expect(400);
    const badSort = await list({
      exercice: 2024,
      sort: 'designation:asc',
    }).expect(422);
    expect(badSort.body.message).toContain('tri');

    await http(manager.token)
      .post(`${API}/amortissements/exercices/abc/verrouiller`)
      .expect(400);
    const outOfRange = await http(manager.token)
      .post(`${API}/amortissements/exercices/1800/verrouiller`)
      .expect(422);
    expect(outOfRange.body.details.code).toBe('PARAMETRE_INVALIDE');
    await http(manager.token)
      .get(`${API}/biens/pas-un-uuid/plan-amortissement`)
      .expect(400);
  });

  it('applique la matrice des droits', async () => {
    const simulate = { exercice: 2024, simulation: true, siteId: siteA };
    const calculer = (s: Session) =>
      http(s.token).post(`${API}/amortissements/calculer`).send(simulate);
    const verrouiller = (s: Session) =>
      http(s.token).post(`${API}/amortissements/exercices/2012/verrouiller`);
    const lister = (s: Session) =>
      http(s.token).get(`${API}/amortissements`).query({ exercice: 2024 });
    const plan = (s: Session) =>
      http(s.token).get(`${API}/biens/${a1.id}/plan-amortissement`);

    // La simulation exige déjà le droit de calcul.
    for (const denied of [responsable, auditor, agent]) {
      await calculer(denied).expect(403);
      await verrouiller(denied).expect(403);
    }
    await calculer(manager).expect(200);
    await calculer({ token: adminToken, id: '' }).expect(200);
    // Exercice 2012 sans ligne : le droit est accordé, la règle métier répond.
    const empty = await verrouiller(manager).expect(422);
    expect(empty.body.details.code).toBe('EXERCICE_VIDE');

    for (const reader of [manager, responsable, auditor]) {
      await lister(reader).expect(200);
      await plan(reader).expect(200);
    }
    await lister(agent).expect(403);
    await plan(agent).expect(403);
    await http(manager.token)
      .get(`${API}/amortissements`)
      .query({ exercice: 2024 })
      .set('Authorization', 'Bearer invalide')
      .expect(401);
  });

  // ------------------------------------------------------------ simulation

  it('simule sans rien écrire (ni ligne ni audit)', async () => {
    const before = await counts();
    const simulation = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: true,
    });
    expect(simulation).toMatchObject({
      exercice: 2024,
      simulation: true,
      calcules: 2,
      inchanges: 0,
      verrouilles: 0,
      supprimes: 0,
      nombreIgnores: 5,
      ignoresTronque: false,
      tronque: false,
      totalDotation: 5478.75,
      totalCumul: 18253.75,
      totalVnc: 3746.25,
    });
    expect(byBien(simulation.lignes, a1.id)).toMatchObject({
      action: 'CREE',
      dotation: 4000,
      cumulAmortissements: 11000,
      valeurNetteComptable: 1000,
      mode: 'LINEAIRE',
    });
    expect(byBien(simulation.lignes, a2.id)).toMatchObject({
      action: 'CREE',
      dotation: 1478.75,
      cumulAmortissements: 7253.75,
      valeurNetteComptable: 2746.25,
      mode: 'DEGRESSIF',
    });
    expect(codesByAsset(simulation.ignores)).toEqual({
      [a3.id]: 'TOTALEMENT_AMORTI',
      [a4.id]: 'NON_AMORTISSABLE',
      [a5.id]: 'DONNEES_INCOMPLETES',
      [a6.id]: 'AVANT_MISE_EN_SERVICE',
      [a7.id]: 'SORTI',
    });
    expect(simulation.ignores.every((i) => i.codeBien)).toBe(true);
    expect(await counts()).toEqual(before);
    expect(await storedRows(2024)).toEqual([]);
  });

  // -------------------------------------------------------------- exécution

  it('enregistre le calcul avec son audit et les identifiants UUID v7', async () => {
    const before = await counts();
    const simulation = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: true,
    });
    const result = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: false,
    });
    expect({ ...result, simulation: true }).toEqual(simulation);
    expect(result.simulation).toBe(false);

    const rows = await storedRows(2024);
    expect(rows.map((r) => r.bienId).sort()).toEqual([a1.id, a2.id].sort());
    const row1 = rows.find((r) => r.bienId === a1.id)!;
    expect(row1).toMatchObject({
      base: '12000.00',
      dotation: '4000.00',
      cumul: '11000.00',
      vnc: '1000.00',
      mode: 'LINEAIRE',
      debut: '2024-01-01',
      fin: '2024-12-31',
      verrouille: false,
      calculePar: manager.id,
    });
    expect(row1.id[14]).toBe('7');
    const row2 = rows.find((r) => r.bienId === a2.id)!;
    expect(row2).toMatchObject({
      dotation: '1478.75',
      cumul: '7253.75',
      vnc: '2746.25',
      mode: 'DEGRESSIF',
    });

    const after = await counts();
    expect(after.rows).toBe(before.rows + 2);
    expect(after.audits).toBe(before.audits + 2);
    const journal = await auditEntries(a1.id);
    expect(journal).toHaveLength(1);
    expect(journal[0]).toMatchObject({
      action: 'AMORTISSEMENT',
      reference_externe: '2024',
      anciennes_valeurs: null,
    });
    expect(journal[0].nouvelles_valeurs).toMatchObject({
      exercice: 2024,
      dotation: '4000.00',
      cumulAmortissements: '11000.00',
    });
    expect(journal[0].champs_modifies).toEqual(
      expect.arrayContaining(['dotation', 'cumulAmortissements', 'exercice']),
    );
    expectNoSecrets(result);
  });

  it('recalcule sans doublon ni audit superflu, puis suit un changement de paramètre', async () => {
    const before = await counts();
    const again = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: false,
    });
    expect(again).toMatchObject({ calcules: 0, inchanges: 2, verrouilles: 0 });
    expect(again.lignes.map((l) => l.action)).toEqual(['INCHANGE', 'INCHANGE']);
    expect(await counts()).toEqual(before);

    // Prorata au jour : les montants changent, chaque changement est audité.
    await setSetting('amortissement_prorata', 'JOUR');
    const simulated = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: true,
    });
    expect(simulated.calcules).toBe(2);
    expect(byBien(simulated.lignes, a1.id)).toMatchObject({
      action: 'MODIFIE',
      dotation: 4000,
      cumulAmortissements: 10860.27, // 4 000 × 261/365 = 2 860,27 en 2022
      valeurNetteComptable: 1139.73,
    });
    expect(await counts()).toEqual(before);
    await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: false,
    });
    expect(
      (await storedRows(2024)).find((r) => r.bienId === a1.id)?.cumul,
    ).toBe('10860.27');
    const changed = (await auditEntries(a1.id)).filter(
      (entry) => entry.reference_externe === '2024',
    );
    expect(changed).toHaveLength(2);
    expect(changed[1].champs_modifies).toEqual(
      expect.arrayContaining(['cumulAmortissements', 'valeurNetteComptable']),
    );
    expect(changed[1].champs_modifies).not.toContain('exercice');
    expect(changed[1].anciennes_valeurs).toMatchObject({
      cumulAmortissements: '11000.00',
    });

    // Retour au prorata au mois : retour aux montants initiaux.
    await setSetting('amortissement_prorata', 'MOIS');
    const restored = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: false,
    });
    expect(restored.calcules).toBe(2);
    expect(
      (await storedRows(2024)).find((r) => r.bienId === a1.id)?.cumul,
    ).toBe('11000.00');
  });

  it('refuse un paramètre invalide sans rien écrire', async () => {
    const before = await counts();
    await setSetting('amortissement_prorata', 'SEMAINE');
    const bad = await http(manager.token)
      .post(`${API}/amortissements/calculer`)
      .send({ exercice: 2024, siteId: siteA, simulation: false })
      .expect(422);
    expect(bad.body.details.code).toBe('PARAMETRE_INVALIDE');
    await setSetting('amortissement_prorata', 'MOIS');

    await setSetting('coefficients_degressifs', { '3-5': 1.25, '5-6': 1.75 });
    const overlap = await http(manager.token)
      .post(`${API}/amortissements/calculer`)
      .send({ exercice: 2024, siteId: siteA, simulation: true })
      .expect(422);
    expect(overlap.body.details.code).toBe('PARAMETRE_INVALIDE');
    await http(manager.token)
      .get(`${API}/biens/${a2.id}/plan-amortissement`)
      .expect(422);
    await setSetting('coefficients_degressifs', {
      '3-4': 1.25,
      '5-6': 1.75,
      '7+': 2.25,
    });
    expect(await counts()).toEqual(before);
  });

  // ---------------------------------------------------------------- liste

  it('liste les lignes avec des totaux exacts sur le jeu filtré', async () => {
    await calculate(manager, {
      exercice: 2024,
      siteId: siteB,
      simulation: false,
    });
    const all = await list(manager, { exercice: 2024 });
    expect(all.meta).toEqual({ total: 3, page: 1, limit: 20, totalPages: 1 });
    expect(all.totaux).toMatchObject({
      nombre: 3,
      totalDotation: 7478.75,
      totalCumul: 24253.75,
      totalVnc: 3746.25,
    });
    expect(all.data.map((d) => d.bien.id).sort()).toEqual(
      [a1.id, a2.id, b1.id].sort(),
    );

    // Totals ignore the pagination.
    const page = await list(manager, {
      exercice: 2024,
      limit: 1,
      page: 2,
      sort: 'dotation:desc',
    });
    expect(page.data).toHaveLength(1);
    expect(page.data[0].bien.id).toBe(b1.id); // 4 000 > 2 000 > 1 478,75
    expect(page.meta).toEqual({ total: 3, page: 2, limit: 1, totalPages: 3 });
    expect(page.totaux.totalDotation).toBe(7478.75);
    const ascending = await list(manager, {
      exercice: 2024,
      sort: 'valeurNetteComptable:asc',
    });
    expect(ascending.data.map((d) => d.bien.id)).toEqual([b1.id, a1.id, a2.id]);

    const onlyB = await list(manager, { exercice: 2024, siteId: siteB });
    expect(onlyB.data.map((d) => d.bien.id)).toEqual([b1.id]);
    expect(onlyB.totaux).toMatchObject({
      totalDotation: 2000,
      totalCumul: 6000,
      totalVnc: 0,
    });

    const byCategory = await list(manager, {
      exercice: 2024,
      categorieId: cat1,
    });
    expect(byCategory.data.map((d) => d.bien.id).sort()).toEqual(
      [a1.id, b1.id].sort(),
    );
    expect(byCategory.totaux.parCategorie).toHaveLength(1);
    expect(byCategory.totaux.parCategorie[0]).toMatchObject({
      id: cat1,
      nombre: 2,
      totalDotation: 6000,
    });

    const groups = all.totaux.parCategorie;
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.id === cat1)).toMatchObject({
      nombre: 2,
      totalDotation: 6000,
      totalCumul: 17000,
      totalVnc: 1000,
    });
    expect(groups.find((g) => g.id === cat2)).toMatchObject({
      nombre: 1,
      totalDotation: 1478.75,
    });

    const centers = all.totaux.parCentreCout;
    expect(centers).toHaveLength(2);
    expect(centers.find((g) => g.id === costCenter)).toMatchObject({
      nombre: 1,
      totalDotation: 4000,
    });
    expect(centers.find((g) => g.id === null)).toMatchObject({
      code: null,
      libelle: 'Sans centre de coûts',
      nombre: 2,
      totalDotation: 3478.75,
    });
    const byCenter = await list(manager, {
      exercice: 2024,
      centreCoutId: costCenter,
    });
    expect(byCenter.data.map((d) => d.bien.id)).toEqual([a1.id]);

    expect(
      (await list(manager, { exercice: 2024, verrouille: true })).meta.total,
    ).toBe(0);
    const unlocked = await list(manager, { exercice: 2024, verrouille: false });
    expect(unlocked.meta.total).toBe(3);
    const none = await list(manager, { exercice: 2024, verrouille: true });
    expect(none.totaux).toMatchObject({
      nombre: 0,
      totalDotation: 0,
      totalCumul: 0,
      totalVnc: 0,
      parCategorie: [],
      parCentreCout: [],
    });
    expect(
      (await list(manager, { exercice: 2024, bienId: a2.id })).data,
    ).toHaveLength(1);
    expect(
      (await list(manager, { exercice: 2024, search: a1.codeBien })).data.map(
        (d) => d.bien.id,
      ),
    ).toEqual([a1.id]);
    // The search is a literal text, not a pattern.
    expect(
      (await list(manager, { exercice: 2024, search: '%' })).meta.total,
    ).toBe(0);
    expect((await list(manager, { exercice: 2031 })).meta.total).toBe(0);

    // Scope: the auditor only sees site A.
    const scoped = await list(auditor, { exercice: 2024 });
    expect(scoped.data.map((d) => d.bien.id).sort()).toEqual(
      [a1.id, a2.id].sort(),
    );
    expect(scoped.totaux.totalDotation).toBe(5478.75);
    expect(
      (await list(outsider, { exercice: 2024 })).data.map((d) => d.bien.id),
    ).toEqual([b1.id]);

    const reads = (sql: string[]) =>
      sql.filter((statement) => statement.includes('/* amortissements-'));
    const small = await countQueries(() =>
      http(manager.token)
        .get(`${API}/amortissements`)
        .query({ exercice: 2024, limit: 1 })
        .expect(200),
    );
    const large = await countQueries(() =>
      http(manager.token)
        .get(`${API}/amortissements`)
        .query({ exercice: 2024, limit: 100 })
        .expect(200),
    );
    expect(reads(small)).toHaveLength(2);
    expect(reads(large)).toHaveLength(2);
    expect(small.length).toBe(large.length);
  });

  // ----------------------------------------------------------------- plan

  it('expose le plan complet d’un bien avec le statut de chaque exercice', async () => {
    const plan = await getPlan(manager, a1.id);
    expect(plan.exercices.map((p) => p.exercice)).toEqual([
      2022, 2023, 2024, 2025,
    ]);
    expect(plan.exercices.map((p) => p.dotation)).toEqual([
      3000, 4000, 4000, 1000,
    ]);
    expect(plan.exercices.map((p) => p.cumulAmortissements)).toEqual([
      3000, 7000, 11000, 12000,
    ]);
    expect(plan.exercices.map((p) => p.valeurNetteComptable)).toEqual([
      9000, 5000, 1000, 0,
    ]);
    expect(plan.exercices.map((p) => p.statut)).toEqual([
      'PREVISIONNEL',
      'PREVISIONNEL',
      'ENREGISTRE',
      'PREVISIONNEL',
    ]);
    expect(plan.exercices.every((p) => !p.ecart)).toBe(true);
    expect(plan.exercices[0]).toMatchObject({
      dateDebutPeriode: '2022-04-01',
      dateFinPeriode: '2022-12-31',
      mode: 'LINEAIRE',
    });
    expect(plan.exercices[2].enregistre).toMatchObject({
      cumulAmortissements: 11000,
    });
    expect(plan.raw).toMatchObject({
      mode: 'LINEAIRE',
      prorata: 'MOIS',
      dureeMois: 36,
      baseAmortissable: 12000,
    });

    const degressive = await getPlan(manager, a2.id);
    expect(degressive.exercices.map((p) => p.dotation)).toEqual([
      3500, 2275, 1478.75, 1373.13, 1373.12,
    ]);
    expect(degressive.raw.coefficient).toBe('1.75');

    const exited = await getPlan(manager, a7.id);
    expect(exited.exercices.map((p) => [p.exercice, p.dotation])).toEqual([
      [2022, 3000],
      [2023, 1500],
    ]);
    expect(exited.exercices[1].dateFinPeriode).toBe('2023-06-30');

    const residual = await getPlan(manager, a3.id);
    expect(residual.exercices.map((p) => p.valeurNetteComptable)).toEqual([
      5500, 1000,
    ]);

    const nonDepreciable = await http(manager.token)
      .get(`${API}/biens/${a4.id}/plan-amortissement`)
      .expect(422);
    expect(nonDepreciable.body.details.code).toBe('BIEN_NON_AMORTISSABLE');
    const incomplete = await http(manager.token)
      .get(`${API}/biens/${a5.id}/plan-amortissement`)
      .expect(422);
    expect(incomplete.body.details.code).toBe('DONNEES_INCOMPLETES');
    await http(manager.token)
      .get(`${API}/biens/${randomUuid()}/plan-amortissement`)
      .expect(404);
    // Out of the user's perimeter: same answer as an unknown asset.
    await http(limited.token)
      .get(`${API}/biens/${b1.id}/plan-amortissement`)
      .expect(404);
    await http(limited.token)
      .get(`${API}/biens/${a1.id}/plan-amortissement`)
      .expect(200);
  });

  // ------------------------------------------------------------- périmètre

  it('limite le calcul aux biens du périmètre et masque les biens hors périmètre', async () => {
    const deleted = await createAsset({
      dateAcquisition: '2022-01-01',
      valeurAcquisition: 100,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 12,
    });
    await http(adminToken)
      .delete(`${API}/biens/${deleted.id}`)
      .expect((res) => expect(res.status).toBeLessThan(300));
    const unknown = randomUuid();

    const before = await counts();
    const scoped = await calculate(limited, {
      exercice: 2024,
      simulation: true,
      bienIds: [a1.id, b1.id, unknown, deleted.id],
    });
    expect(scoped.lignes.map((l) => l.bienId)).toEqual([a1.id]);
    expect(
      scoped.ignores
        .filter((i) => i.code === 'BIEN_INTROUVABLE')
        .map((i) => i.bienId)
        .sort(),
    ).toEqual([b1.id, unknown, deleted.id].sort());
    expect(
      scoped.ignores.every(
        (i) => i.code !== 'BIEN_INTROUVABLE' || i.codeBien === null,
      ),
    ).toBe(true);

    const unfiltered = await calculate(limited, {
      exercice: 2024,
      simulation: true,
    });
    expect(unfiltered.lignes.map((l) => l.bienId).sort()).toEqual(
      [a1.id, a2.id].sort(),
    );
    const otherSite = await calculate(limited, {
      exercice: 2024,
      simulation: true,
      siteId: siteB,
    });
    expect(otherSite.lignes).toEqual([]);
    expect(otherSite.nombreIgnores).toBe(0);
    const admin = await calculate(
      { token: adminToken, id: '' },
      {
        exercice: 2024,
        simulation: true,
        siteId: siteB,
      },
    );
    expect(admin.lignes.map((l) => l.bienId)).toEqual([b1.id]);
    // Filters combine with bienIds.
    const combined = await calculate(manager, {
      exercice: 2024,
      simulation: true,
      siteId: siteA,
      categorieId: cat2,
      bienIds: [a1.id, a2.id],
    });
    expect(combined.lignes.map((l) => l.bienId)).toEqual([a2.id]);
    expect(await counts()).toEqual(before);
  });

  // ------------------------------------------------------------ concurrence

  it('serialise les calculs concurrents d’un même exercice', async () => {
    const simulation = await calculate(manager, {
      exercice: 2025,
      siteId: siteA,
      simulation: true,
    });
    const expected = simulation.calcules;
    expect(expected).toBeGreaterThanOrEqual(3);
    const body = { exercice: 2025, siteId: siteA, simulation: false };
    const responses = await Promise.all([
      http(manager.token).post(`${API}/amortissements/calculer`).send(body),
      http(limited.token).post(`${API}/amortissements/calculer`).send(body),
      http(manager.token).post(`${API}/amortissements/calculer`).send(body),
    ]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    const bodies = responses.map((r) => r.body as CalcBody);
    expect(bodies.reduce((sum, b) => sum + b.calcules, 0)).toBe(expected);
    expect(bodies.reduce((sum, b) => sum + b.inchanges, 0)).toBe(expected * 2);

    const rows = await storedRows(2025);
    expect(rows).toHaveLength(expected);
    expect(new Set(rows.map((r) => r.bienId)).size).toBe(expected);
    const duplicates = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM (
         SELECT bien_id FROM amortissements_biens
         WHERE exercice = 2025 AND deleted_at IS NULL AND bien_id = ANY($1::uuid[])
         GROUP BY bien_id HAVING count(*) > 1) d`,
      [tracked],
    );
    expect(duplicates[0].n).toBe(0);
    const audits = await auditEntries(a1.id);
    expect(audits.filter((e) => e.reference_externe === '2025')).toHaveLength(
      1,
    );

    // Calculation and locking at the same time: one or the other goes first, never a mix.
    const mixed = await Promise.all([
      http(manager.token).post(`${API}/amortissements/calculer`).send(body),
      http(manager.token).post(
        `${API}/amortissements/exercices/2025/verrouiller`,
      ),
    ]);
    expect([200, 409]).toContain(mixed[0].status);
    expect(mixed[1].status).toBe(200);
    if (mixed[0].status === 409) {
      expect(mixed[0].body.details.code).toBe('EXERCICE_VERROUILLE');
    }
    const locked = await storedRows(2025);
    expect(locked).toHaveLength(expected);
    expect(locked.every((r) => r.verrouille)).toBe(true);
  });

  // -------------------------------------------------------------- atomicité

  it('annule tout le calcul quand le journal d’audit échoue', async () => {
    const before = await counts();
    const audit = harness.app.get(AuditService);
    const original = audit.recordMany.bind(audit);
    let calls = 0;
    const spy = jest
      .spyOn(audit, 'recordMany')
      .mockImplementation(async (manager, inputs) => {
        calls += 1;
        // The last entry is the one that fails: the others were written first.
        await original(manager, inputs.slice(0, -1));
        throw new Error('échec simulé du journal');
      });
    try {
      await http(manager.token)
        .post(`${API}/amortissements/calculer`)
        .send({ exercice: 2022, siteId: siteA, simulation: false })
        .expect(500);
    } finally {
      spy.mockRestore();
    }
    expect(calls).toBe(1);
    expect(await counts()).toEqual(before);
    expect(await storedRows(2022)).toEqual([]);

    const done = await calculate(manager, {
      exercice: 2022,
      siteId: siteA,
      simulation: false,
    });
    expect(done.calcules).toBe(4); // a1, a2, a3, a7
    expect((await counts()).audits).toBe(before.audits + 4);
    const a3Row = (await storedRows(2022)).find((r) => r.bienId === a3.id);
    expect(a3Row).toMatchObject({ dotation: '4500.00', vnc: '5500.00' });
  });

  // ------------------------------------- sortie, annulation, lignes sans objet

  it('suit la sortie d’un bien, son annulation et supprime les lignes sans objet', async () => {
    const first = await calculate(manager, {
      exercice: 2023,
      siteId: siteA,
      simulation: false,
    });
    expect(first.calcules).toBe(4); // a1, a2, a3, a7
    const exitedRow = (await storedRows(2023)).find((r) => r.bienId === a7.id);
    expect(exitedRow).toMatchObject({
      dotation: '1500.00',
      cumul: '4500.00',
      fin: '2023-06-30',
    });

    // Cancelling the exit: the asset depreciates the whole year again.
    const current = await getAsset(a7.id);
    await http(adminToken)
      .post(`${API}/biens/${a7.id}/annuler-sortie`)
      .send({ version: current.version })
      .expect((res) => expect(res.status).toBeLessThan(300));
    const recalculated = await calculate(manager, {
      exercice: 2023,
      siteId: siteA,
      simulation: false,
    });
    expect(recalculated).toMatchObject({ calcules: 1, inchanges: 3 });
    expect(byBien(recalculated.lignes, a7.id)).toMatchObject({
      action: 'MODIFIE',
      dotation: 3000,
    });
    const history = await auditEntries(a7.id);
    const last = history[history.length - 1];
    expect(last.champs_modifies).toEqual(
      expect.arrayContaining(['dotation', 'dateFinPeriode']),
    );

    // A row that no longer has a reason to exist is deleted and journalised.
    const leaving = await createAsset({
      dateAcquisition: '2022-01-03',
      valeurAcquisition: 12000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 48,
    });
    const created = await calculate(manager, {
      exercice: 2023,
      siteId: siteA,
      simulation: false,
    });
    expect(created.calcules).toBe(1);
    expect((await storedRows(2023)).some((r) => r.bienId === leaving.id)).toBe(
      true,
    );
    await exitAsset(leaving, '2022-09-10');
    const simulated = await calculate(manager, {
      exercice: 2023,
      siteId: siteA,
      simulation: true,
    });
    expect(byBien(simulated.lignes, leaving.id)).toMatchObject({
      action: 'SUPPRIME',
    });
    expect((await storedRows(2023)).some((r) => r.bienId === leaving.id)).toBe(
      true,
    );

    const removed = await calculate(manager, {
      exercice: 2023,
      siteId: siteA,
      simulation: false,
    });
    expect(removed).toMatchObject({ supprimes: 1, calcules: 0, inchanges: 4 });
    expect(codesByAsset(removed.ignores)[leaving.id]).toBe('SORTI');
    expect((await storedRows(2023)).some((r) => r.bienId === leaving.id)).toBe(
      false,
    );
    const trail = await auditEntries(leaving.id);
    const deletion = trail[trail.length - 1];
    expect(deletion).toMatchObject({
      action: 'AMORTISSEMENT',
      reference_externe: '2023',
      nouvelles_valeurs: null,
    });
    expect(deletion.anciennes_valeurs).toMatchObject({ dotation: '3000.00' });

    // The exit of the first asset is recorded again: its line goes back to the prorata.
    await exitAsset(a7, '2023-06-20');
    const back = await calculate(manager, {
      exercice: 2023,
      siteId: siteA,
      simulation: false,
    });
    expect(back).toMatchObject({ calcules: 1, inchanges: 3 });
    expect(
      (await storedRows(2023)).find((r) => r.bienId === a7.id)?.dotation,
    ).toBe('1500.00');
  });

  // -------------------------------------------------- écart entre plan et ligne

  it('signale l’écart entre une ligne enregistrée et le plan théorique', async () => {
    const old = await createAsset({
      dateAcquisition: '2018-01-10',
      dateMiseEnService: '2018-01-15',
      valeurAcquisition: 6000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 36,
    });
    const run = await calculate(manager, {
      exercice: 2019,
      siteId: siteA,
      simulation: false,
    });
    expect(run.calcules).toBe(1);
    expect(byBien(run.lignes, old.id)).toMatchObject({
      dotation: 2000,
      cumulAmortissements: 4000,
    });
    await harness.dataSource.query(
      `UPDATE biens_immos SET date_mise_en_service = '2018-07-15' WHERE id = $1`,
      [old.id],
    );
    const plan = await getPlan(manager, old.id);
    expect(plan.exercices.map((p) => [p.exercice, p.dotation])).toEqual([
      [2018, 1000],
      [2019, 2000],
      [2020, 2000],
      [2021, 1000],
    ]);
    const stored = plan.exercices.find((p) => p.exercice === 2019)!;
    expect(stored).toMatchObject({
      statut: 'ENREGISTRE',
      ecart: true,
      cumulAmortissements: 3000,
    });
    expect(stored.enregistre?.cumulAmortissements).toBe(4000);
    expect(plan.exercices.filter((p) => p.ecart)).toHaveLength(1);
    // The plan reports the gap, it never rewrites the row.
    expect((await storedRows(2019))[0].cumul).toBe('4000.00');
  });

  // ------------------------------------------------------------ verrouillage

  it('verrouille un exercice selon le périmètre, de façon idempotente', async () => {
    // Exercice 2024 holds lines of both sites: a user limited to A cannot lock it.
    const refused = await http(limited.token)
      .post(`${API}/amortissements/exercices/2024/verrouiller`)
      .expect(403);
    expect(refused.body.details.code).toBe('PERIMETRE_INSUFFISANT');
    await http(outsider.token)
      .post(`${API}/amortissements/exercices/2024/verrouiller`)
      .expect(403);
    expect((await storedRows(2024)).every((r) => !r.verrouille)).toBe(true);

    // Exercice 2023 only holds lines of site A.
    const rows2023 = (await storedRows(2023)).length;
    const own = await http(limited.token)
      .post(`${API}/amortissements/exercices/2023/verrouiller`)
      .expect(200);
    expect(own.body).toMatchObject({
      exercice: 2023,
      verrouilles: rows2023,
      dejaVerrouilles: 0,
      total: rows2023,
    });

    const result = await http(manager.token)
      .post(`${API}/amortissements/exercices/2024/verrouiller`)
      .expect(200);
    expect(result.body).toMatchObject({
      exercice: 2024,
      verrouilles: 3,
      dejaVerrouilles: 0,
      total: 3,
    });
    const again = await http(manager.token)
      .post(`${API}/amortissements/exercices/2024/verrouiller`)
      .expect(200);
    expect(again.body).toMatchObject({ verrouilles: 0, dejaVerrouilles: 3 });
    const empty = await http(manager.token)
      .post(`${API}/amortissements/exercices/2010/verrouiller`)
      .expect(422);
    expect(empty.body.details.code).toBe('EXERCICE_VIDE');

    // A locked exercice is never recalculated.
    const lockedRows = await storedRows(2024);
    expect(lockedRows.every((r) => r.verrouille)).toBe(true);
    const before = await counts();
    const refusedRecalc = await http(manager.token)
      .post(`${API}/amortissements/calculer`)
      .send({ exercice: 2024, siteId: siteA, simulation: false })
      .expect(409);
    expect(refusedRecalc.body.details.code).toBe('EXERCICE_VERROUILLE');
    expect(await counts()).toEqual(before);
    expect(await storedRows(2024)).toEqual(lockedRows);

    // The simulation still reports it, without failing.
    const simulated = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: true,
    });
    expect(simulated).toMatchObject({
      calcules: 0,
      inchanges: 0,
      verrouilles: 2,
    });
    expect(simulated.lignes.map((l) => l.action)).toEqual([
      'VERROUILLE',
      'VERROUILLE',
    ]);

    const plan = await getPlan(manager, a1.id);
    expect(plan.exercices.find((p) => p.exercice === 2024)?.statut).toBe(
      'VERROUILLE',
    );
    const listed = await list(manager, { exercice: 2024, verrouille: true });
    expect(listed.meta.total).toBe(3);
  });

  it('complète un exercice verrouillé pour les biens qui n’ont pas encore de ligne', async () => {
    const late = await createAsset({
      dateAcquisition: '2023-01-01',
      valeurAcquisition: 12000,
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 36,
    });
    const lockedBefore = await storedRows(2024);
    const result = await calculate(manager, {
      exercice: 2024,
      siteId: siteA,
      simulation: false,
    });
    expect(result).toMatchObject({ calcules: 1, verrouilles: 2, inchanges: 0 });
    expect(byBien(result.lignes, late.id)).toMatchObject({
      action: 'CREE',
      dotation: 4000,
      cumulAmortissements: 8000,
    });
    const after = await storedRows(2024);
    for (const row of lockedBefore) {
      expect(after.find((r) => r.bienId === row.bienId)).toEqual(row);
    }
    expect(after.find((r) => r.bienId === late.id)?.verrouille).toBe(false);
  });

  // ---------------------------------------------------------- non-régression

  it('conserve les règles existantes sur les biens amortis', async () => {
    const current = await getAsset(a1.id);
    const refused = await http(adminToken)
      .patch(`${API}/biens/${a1.id}`)
      .send({ version: current.version, valeurAcquisition: 13000 })
      .expect(409);
    expect(refused.body.details.code).toBe('AMORTISSEMENT_EXISTANT');
    await http(adminToken)
      .patch(`${API}/biens/${a1.id}`)
      .send({ version: current.version, designation: 'Libellé modifié' })
      .expect(200);

    const history = await http(adminToken)
      .get(`${API}/biens/${a1.id}/historique`)
      .expect(200);
    const actions = (history.body.data as { action: string }[]).map(
      (entry) => entry.action,
    );
    expect(actions).toContain('AMORTISSEMENT');
    expect(actions).toContain('MODIFICATION');

    expectNoSecrets(history.body);
  });

  // ---------------------------------------------------------------- helpers

  function http(token: string) {
    const server = harness.app.getHttpServer();
    return {
      get: (url: string) =>
        request(server)
          .get(url)
          .set(...bearer({ accessToken: token })),
      post: (url: string) =>
        request(server)
          .post(url)
          .set(...bearer({ accessToken: token })),
      patch: (url: string) =>
        request(server)
          .patch(url)
          .set(...bearer({ accessToken: token })),
      delete: (url: string) =>
        request(server)
          .delete(url)
          .set(...bearer({ accessToken: token })),
    };
  }

  function randomUuid(): string {
    return `00000000-0000-4000-8000-${randomBytes(6).toString('hex')}`;
  }

  async function createPlace(site: string, tag: string): Promise<string> {
    const location = await http(adminToken)
      .post(`${API}/localisations`)
      .send({ code: `L${tag}${suffix}`, nom: `Lieu ${tag}`, siteId: site })
      .expect(201);
    const zone = await http(adminToken)
      .post(`${API}/zones`)
      .send({
        code: `Z${tag}${suffix}`,
        nom: `Zone ${tag}`,
        localisationId: location.body.id,
      })
      .expect(201);
    const place = await http(adminToken)
      .post(`${API}/emplacements`)
      .send({
        code: `P${tag}${suffix}`,
        nom: `Emplacement ${tag}`,
        zoneId: zone.body.id,
      })
      .expect(201);
    return place.body.id as string;
  }

  async function createCategory(
    tag: string,
    extra: Record<string, unknown>,
  ): Promise<string> {
    const prefix = `D${tag}${suffix}`;
    const family = await http(adminToken)
      .post(`${API}/familles-biens`)
      .send({ code: `F${tag}${suffix}`, libelle: 'Famille', nature: 'AUTRE' })
      .expect(201);
    const category = await http(adminToken)
      .post(`${API}/categories-biens`)
      .send({
        code: prefix,
        libelle: `Catégorie ${prefix}`,
        familleId: family.body.id,
        prefixeCode: prefix,
        ...extra,
      })
      .expect(201);
    return category.body.id as string;
  }

  async function userSession(
    roleCode: string,
    siteIds: string[],
  ): Promise<Session> {
    const password = generatePassword();
    const email = uniqueEmail(roleCode.toLowerCase());
    const roleId = await roleIdByCode(harness.dataSource, roleCode);
    const created = await http(adminToken)
      .post(`${API}/users`)
      .send({
        nom: 'Test',
        prenom: roleCode,
        email,
        motDePasse: password,
        roleIds: [roleId],
        siteIds,
      })
      .expect(201);
    const session = await loginWithPasswordChanged(
      harness.app,
      email,
      password,
    );
    return { token: session.tokens.accessToken, id: created.body.id as string };
  }

  async function createAsset(
    overrides: Record<string, unknown>,
    place: string = placeA,
  ): Promise<AssetBody> {
    serial += 1;
    const response = await http(adminToken)
      .post(`${API}/biens`)
      .send({
        designation: `Bien amortissement ${serial}`,
        categorieId: cat1,
        emplacementId: place,
        etat: 'BON',
        marque: 'ACME',
        numeroSerie: `AM-${suffix}-${serial}-${randomBytes(2).toString('hex')}`,
        ...overrides,
      })
      .expect(201);
    const asset = response.body as AssetBody;
    tracked.push(asset.id);
    return asset;
  }

  async function getAsset(id: string): Promise<AssetBody> {
    const response = await http(adminToken)
      .get(`${API}/biens/${id}`)
      .expect(200);
    return response.body as AssetBody;
  }

  async function exitAsset(asset: AssetBody, date: string): Promise<void> {
    const current = await getAsset(asset.id);
    await http(adminToken)
      .post(`${API}/biens/${asset.id}/sortie`)
      .send({
        statut: 'CEDE',
        dateSortie: date,
        motifSortie: 'Cession de test',
        version: current.version,
      })
      .expect((res) => expect(res.status).toBeLessThan(300));
  }

  async function calculate(
    session: Session,
    body: Record<string, unknown>,
  ): Promise<CalcBody> {
    const response = await http(session.token)
      .post(`${API}/amortissements/calculer`)
      .send(body)
      .expect(200);
    return response.body as CalcBody;
  }

  async function list(
    session: Session,
    query: Record<string, unknown>,
  ): Promise<ListBody> {
    const response = await http(session.token)
      .get(`${API}/amortissements`)
      .query(query)
      .expect(200);
    return response.body as ListBody;
  }

  async function getPlan(session: Session, id: string) {
    const response = await http(session.token)
      .get(`${API}/biens/${id}/plan-amortissement`)
      .expect(200);
    const raw = response.body as {
      plan: PlanItem[];
      coefficient: string | null;
      baseAmortissable: number;
    } & Record<string, unknown>;
    return { exercices: raw.plan, raw };
  }

  function byBien(lines: Line[], id: string): Line | undefined {
    return lines.find((line) => line.bienId === id);
  }

  function codesByAsset(ignored: Ignored[]): Record<string, string> {
    return Object.fromEntries(ignored.map((i) => [i.bienId, i.code]));
  }

  async function setSetting(key: string, value: unknown): Promise<void> {
    await harness.dataSource.query(
      `UPDATE parametres SET valeur = $2::jsonb WHERE cle = $1`,
      [key, JSON.stringify(value)],
    );
    harness.app.get(SettingsService).invalidate();
  }

  async function counts(): Promise<{ rows: number; audits: number }> {
    const [rows] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM amortissements_biens
       WHERE bien_id = ANY($1::uuid[])`,
      [tracked],
    );
    const [audits] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM journal_audit_biens
       WHERE action = 'AMORTISSEMENT' AND bien_id = ANY($1::uuid[])`,
      [tracked],
    );
    return { rows: rows.n, audits: audits.n };
  }

  async function storedRows(exercice: number): Promise<StoredRow[]> {
    return harness.dataSource.query<StoredRow[]>(
      `SELECT bien_id AS "bienId", id,
              dotation::text AS dotation, cumul_amortissements::text AS cumul,
              valeur_nette_comptable::text AS vnc,
              base_amortissable::text AS base, mode,
              to_char(date_debut_periode, 'YYYY-MM-DD') AS debut,
              to_char(date_fin_periode, 'YYYY-MM-DD') AS fin,
              verrouille, calcule_par AS "calculePar"
       FROM amortissements_biens
       WHERE exercice = $1 AND deleted_at IS NULL AND bien_id = ANY($2::uuid[])
       ORDER BY bien_id`,
      [exercice, tracked],
    );
  }

  async function auditEntries(assetId: string) {
    return harness.dataSource.query<
      {
        action: string;
        reference_externe: string | null;
        champs_modifies: string[];
        anciennes_valeurs: Record<string, unknown> | null;
        nouvelles_valeurs: Record<string, unknown> | null;
      }[]
    >(
      `SELECT action, reference_externe, champs_modifies,
              anciennes_valeurs, nouvelles_valeurs
       FROM journal_audit_biens
       WHERE bien_id = $1 AND action = 'AMORTISSEMENT'
       ORDER BY created_at, id`,
      [assetId],
    );
  }

  /** Every statement sent to PostgreSQL, whether inside a transaction or not. */
  async function countQueries(
    run: () => PromiseLike<unknown>,
  ): Promise<string[]> {
    const sql: string[] = [];
    const original = PostgresQueryRunner.prototype.query;
    const spy = jest
      .spyOn(PostgresQueryRunner.prototype, 'query')
      .mockImplementation(function (
        this: PostgresQueryRunner,
        ...args: Parameters<typeof original>
      ) {
        sql.push(String(args[0]));
        return original.apply(this, args);
      });
    try {
      await run();
      return sql;
    } finally {
      spy.mockRestore();
    }
  }
});
