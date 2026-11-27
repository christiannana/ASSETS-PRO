import { randomBytes, randomUUID } from 'node:crypto';
import * as ExcelJS from 'exceljs';
import request from 'supertest';
import { BIENS_COLUMNS } from '../src/modules/import-export/import/biens-columns';
import { readXlsxSheet } from '../src/modules/import-export/xlsx/xlsx-sheet-reader';
import { SettingsService } from '../src/modules/settings/settings.service';
import {
  API,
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

interface Area {
  siteId: string;
  siteCode: string;
  localisationId: string;
  zoneId: string;
  zoneCode: string;
  localisationCode: string;
  placeId: string;
  placeCode: string;
  otherPlaceId: string;
}

interface JobBody {
  id: string;
  type: string;
  nomFichier: string;
  statut: string;
  mode: string;
  totalLignes: number;
  lignesOk: number;
  lignesErreur: number;
  rapportErreurs: { ligne: number; colonne: string; message: string }[];
  rapportTronque: boolean;
  lancePar: string;
  creeLe: string;
  termineLe: string | null;
}

type Cells = Record<string, unknown>;

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function binary(
  res: request.Response,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

/** Rows of a sheet keyed by the header row (dates → `AAAA-MM-JJ`). */
async function sheetRows(buffer: Buffer, name: string): Promise<Cells[]> {
  const headers = new Map<number, string>();
  const rows: Cells[] = [];
  for await (const row of readXlsxSheet(buffer, name)) {
    if (headers.size === 0) {
      for (const [column, cell] of row.cells) {
        if (cell.kind === 'text') {
          headers.set(column, cell.value);
        }
      }
      continue;
    }
    const record: Cells = {};
    for (const [column, header] of headers) {
      const cell = row.cells.get(column);
      record[header] =
        cell && cell.kind !== 'empty' && cell.kind !== 'error'
          ? cell.value
          : null;
    }
    rows.push(record);
  }
  return rows;
}

async function workbookBuffer(
  sheetName: string,
  headers: string[],
  rows: unknown[][],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers);
  for (const values of rows) {
    sheet.addRow(values);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('Import / export Excel (e2e)', () => {
  let harness: TestApp;
  let adminToken: string;
  let manager: Session;
  let limited: Session;
  let outsider: Session;
  let responsable: Session;
  let auditor: Session;
  let agent: Session;
  let areaA: Area;
  let areaB: Area;
  let category: string;
  let categoryCode: string;
  let noDepreciationCategoryCode: string;
  let serviceCode: string;
  let costCenterCode: string;
  let supplierCode: string;
  let serial = 0;
  const suffix = randomBytes(2).toString('hex').toUpperCase();
  const FORMULA = `=1+1 ${suffix}`;

  beforeAll(async () => {
    harness = await createTestApp();
    const seeded = await resetAndSeed(harness.dataSource);
    const session = await loginWithPasswordChanged(
      harness.app,
      seeded.email,
      seeded.password,
    );
    adminToken = session.tokens.accessToken;
    areaA = await createArea('A');
    areaB = await createArea('B');

    categoryCode = `I8${suffix}`;
    category = await createCategory('1', categoryCode, {
      dureeAmortissementDefautMois: 36,
      tauxDefaut: 20,
    });
    noDepreciationCategoryCode = `N8${suffix}`;
    await createCategory('2', noDepreciationCategoryCode, {
      amortissable: false,
      modeAmortissementDefaut: 'NON_AMORTISSABLE',
    });
    serviceCode = `SV8${suffix}`;
    await http(adminToken)
      .post(`${API}/services`)
      .send({ code: serviceCode, nom: 'Service import' })
      .expect(201);
    costCenterCode = `CC8${suffix}`;
    await http(adminToken)
      .post(`${API}/centres-couts`)
      .send({ code: costCenterCode, libelle: 'Centre import' })
      .expect(201);
    supplierCode = `FO8${suffix}`;
    await http(adminToken)
      .post(`${API}/fournisseurs`)
      .send({ code: supplierCode, raisonSociale: 'Fournisseur import' })
      .expect(201);

    manager = await userSession('GESTIONNAIRE_PATRIMOINE', [
      areaA.siteId,
      areaB.siteId,
    ]);
    limited = await userSession('GESTIONNAIRE_PATRIMOINE', [areaA.siteId]);
    outsider = await userSession('GESTIONNAIRE_PATRIMOINE', [areaB.siteId]);
    responsable = await userSession('RESPONSABLE_SERVICE', [areaA.siteId]);
    auditor = await userSession('AUDITEUR', [areaA.siteId]);
    agent = await userSession('AGENT_INVENTAIRE', [areaA.siteId]);
  });

  afterAll(async () => {
    await setSetting('taille_max_upload_mo', 20);
    await harness.app.close();
  });

  // ------------------------------------------------------------ modèle

  it('fournit le modèle Excel aux seuls rôles autorisés, limité au périmètre', async () => {
    const url = `${API}/import-export/biens/modele`;
    await request(harness.app.getHttpServer()).get(url).expect(401);
    for (const forbidden of [responsable, auditor, agent]) {
      await http(forbidden.token).get(url).expect(403);
    }

    const full = await download(manager.token, url);
    expect(full.type).toBe(XLSX);
    expect(full.headers['cache-control']).toBe('no-store');
    expect(full.headers['x-content-type-options']).toBe('nosniff');
    expect(full.headers['content-disposition']).toMatch(
      /^attachment; filename="modele-import-biens-\d{8}\.xlsx"$/,
    );
    const headers = BIENS_COLUMNS.map((column) => column.key);
    const sheet = await sheetRows(full.body, 'Biens');
    expect(sheet).toHaveLength(0);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(full.body as unknown as ExcelJS.Buffer);
    expect(workbook.worksheets.map((item) => item.name)).toEqual([
      'Biens',
      'Listes',
      'Instructions',
    ]);
    expect(
      (workbook.getWorksheet('Biens')?.getRow(1).values as unknown[]).slice(1),
    ).toEqual(headers);

    const scoped = await download(limited.token, url);
    const lists = await sheetText(scoped.body, 'Listes');
    expect(lists).toContain(areaA.siteCode);
    expect(lists).not.toContain(areaB.siteCode);
    const all = await sheetText(full.body, 'Listes');
    expect(all).toContain(areaA.siteCode);
    expect(all).toContain(areaB.siteCode);
    expect(all).toContain(categoryCode);
  });

  // ------------------------------------------------------------ fichiers refusés

  it('refuse les requêtes et fichiers invalides, et garde une trace du job', async () => {
    const url = `${API}/import-export/biens/importer`;
    const good = await biensFile([row()]);

    await request(harness.app.getHttpServer()).post(url).expect(401);
    for (const forbidden of [responsable, auditor, agent]) {
      await http(forbidden.token)
        .post(url)
        .field('mode', 'SIMULATION')
        .attach('fichier', good, 'biens.xlsx')
        .expect(403);
    }
    await importFile(manager, good, { mode: undefined }).expect(422);
    await importFile(manager, good, { mode: 'DEMAIN' }).expect(422);
    await importFile(manager, good, {
      mode: 'SIMULATION',
      partiel: 'peut-etre',
    }).expect(422);
    await http(manager.token).post(url).field('mode', 'SIMULATION').expect(422);
    await http(manager.token)
      .post(url)
      .field('mode', 'SIMULATION')
      .attach('fichier', Buffer.alloc(0), 'vide.xlsx')
      .expect(422);

    const notExcel = await importFile(
      manager,
      Buffer.from('designation;categorie\nX;Y\n'),
      { mode: 'SIMULATION' },
    ).expect(422);
    expect((notExcel.body as ErrorBody).details.code).toBe('FICHIER_INVALIDE');
    const failedJob = await getJob(
      manager,
      (notExcel.body as ErrorBody).details.jobId as string,
    );
    expect(failedJob).toMatchObject({
      statut: 'ECHEC',
      totalLignes: 0,
      lignesOk: 0,
    });
    expect(failedJob.rapportErreurs[0]).toMatchObject({ ligne: 0 });

    const headers = BIENS_COLUMNS.map((column) => column.key);
    const unknown = await workbookBuffer(
      'Biens',
      [...headers, 'colonne_inventee'],
      [[]],
    );
    const unknownRes = await importFile(manager, unknown, {
      mode: 'SIMULATION',
    }).expect(422);
    expect((unknownRes.body as ErrorBody).details.code).toBe(
      'COLONNES_INCONNUES',
    );

    const missing = await workbookBuffer(
      'Biens',
      headers.filter((key) => key !== 'valeur_acquisition'),
      [['x']],
    );
    const missingRes = await importFile(manager, missing, {
      mode: 'SIMULATION',
    }).expect(422);
    expect((missingRes.body as ErrorBody).details.code).toBe(
      'COLONNES_MANQUANTES',
    );

    const noSheet = await workbookBuffer('Autre', headers, [['x']]);
    const noSheetRes = await importFile(manager, noSheet, {
      mode: 'SIMULATION',
    }).expect(422);
    expect((noSheetRes.body as ErrorBody).details.code).toBe(
      'FEUILLE_INTROUVABLE',
    );

    const empty = await workbookBuffer('Biens', headers, []);
    const emptyRes = await importFile(manager, empty, {
      mode: 'EXECUTION',
    }).expect(422);
    expect((emptyRes.body as ErrorBody).details.code).toBe('AUCUNE_LIGNE');

    const tooMany = await workbookBuffer(
      'Biens',
      headers,
      Array.from({ length: 10_001 }, () => ['x']),
    );
    const tooManyRes = await importFile(manager, tooMany, {
      mode: 'SIMULATION',
    }).expect(422);
    expect((tooManyRes.body as ErrorBody).details.code).toBe('TROP_DE_LIGNES');

    await setSetting('taille_max_upload_mo', 0.001);
    await importFile(manager, good, { mode: 'SIMULATION' }).expect(413);
    await setSetting('taille_max_upload_mo', 20);
    await importFile(manager, good, { mode: 'SIMULATION' }).expect(201);
  });

  // ------------------------------------------------------------ simulation

  it('simule un import sans rien écrire et rapporte les erreurs ligne par ligne', async () => {
    const before = await countImported();
    const valid1 = row();
    const valid2 = row({ date_acquisition: new Date(Date.UTC(2024, 2, 3)) });
    const unknownCategory = row({ categorie: 'INCONNUE' });
    const wrongPlace = row({ emplacement: 'NULLE-PART' });
    const badDate = row({ date_acquisition: '31/02/2024' });
    const badMoney = row({ valeur_acquisition: 12.345 });
    const duplicate = row({ numero_serie: valid1.numero_serie });
    const file = await biensFile([
      valid1,
      valid2,
      unknownCategory,
      wrongPlace,
      badDate,
      badMoney,
      duplicate,
    ]);

    const job = await runImport(manager, file, { mode: 'SIMULATION' });
    expect(job).toMatchObject({
      type: 'BIENS',
      mode: 'SIMULATION',
      statut: 'PARTIEL',
      totalLignes: 7,
      lignesOk: 2,
      lignesErreur: 5,
      rapportTronque: false,
      lancePar: manager.id,
    });
    expect(job.termineLe).not.toBeNull();
    const byLine = (line: number) =>
      job.rapportErreurs.filter((error) => error.ligne === line);
    expect(byLine(4)[0].colonne).toBe('categorie');
    expect(byLine(5)[0].colonne).toBe('emplacement');
    expect(byLine(6)[0].colonne).toBe('date_acquisition');
    expect(byLine(7)[0].colonne).toBe('valeur_acquisition');
    expect(byLine(8)[0].colonne).toBe('numero_serie');
    expect(byLine(8)[0].message).toContain('ligne 2');
    expect(job.rapportErreurs.every((error) => error.message.length > 0)).toBe(
      true,
    );
    expect(await countImported()).toEqual(before);
    expectNoSecrets(job);

    const clean = await runImport(manager, await biensFile([row(), row()]), {
      mode: 'SIMULATION',
    });
    expect(clean).toMatchObject({
      statut: 'TERMINE',
      lignesOk: 2,
      lignesErreur: 0,
      rapportErreurs: [],
    });
    expect(await countImported()).toEqual(before);
  });

  // ------------------------------------------------------------ exécution

  it('exécute un import : codes séquentiels, valeurs par défaut, codes-barres et audit', async () => {
    const before = await countImported();
    const rows = [
      row({
        designation: FORMULA,
        statut: 'EN_SERVICE',
        etat: 'NEUF',
        service: serviceCode,
        centre_cout: costCenterCode,
        fournisseur: supplierCode,
        numero_facture: 'FAC-1',
        numero_bon_commande: 'BC-1',
        date_mise_en_service: '2024-05-20',
        garantie_fin: '2027-05-10',
        valeur_residuelle: 100.5,
      }),
      row({ date_acquisition: '10/06/2024', mode_amortissement: 'DEGRESSIF' }),
      row({ categorie: noDepreciationCategoryCode }),
      row({ site: areaB.siteCode, ...placeOf(areaB) }),
    ];
    const job = await runImport(manager, await biensFile(rows), {
      mode: 'EXECUTION',
    });
    expect(job).toMatchObject({
      statut: 'TERMINE',
      mode: 'EXECUTION',
      totalLignes: 4,
      lignesOk: 4,
      lignesErreur: 0,
    });
    const stored = await importedAssets(job.id);
    expect(stored).toHaveLength(4);
    stored.forEach((asset) => {
      expect(asset.id[14]).toBe('7');
      expect(asset.barcode).toBe(asset.codeBien);
    });
    const first = stored.find((asset) => asset.designation === FORMULA);
    expect(first).toMatchObject({
      statut: 'EN_SERVICE',
      etat: 'NEUF',
      devise: 'XAF',
      marque: 'ACME',
      valeurAcquisition: '1500.00',
      valeurResiduelle: '100.50',
      dateAcquisition: '2024-05-10',
      dateMiseEnService: '2024-05-20',
      garantieFin: '2027-05-10',
      modeAmortissement: 'LINEAIRE',
      dureeAmortissementMois: 36,
      numeroFacture: 'FAC-1',
    });
    expect(first?.codeBien).toMatch(
      new RegExp(`^${categoryCode}-${areaA.siteCode}-2024-\\d{5,}$`),
    );
    const degressive = stored.find(
      (asset) => asset.modeAmortissement === 'DEGRESSIF',
    );
    expect(degressive?.dateAcquisition).toBe('2024-06-10');
    const flat = stored.find(
      (asset) => asset.modeAmortissement === 'NON_AMORTISSABLE',
    );
    expect(flat?.codeBien.startsWith(`${noDepreciationCategoryCode}-`)).toBe(
      true,
    );
    const other = stored.find((asset) =>
      asset.codeBien.includes(`-${areaB.siteCode}-`),
    );
    expect(other).toBeDefined();

    const sameKey = stored
      .filter((asset) =>
        asset.codeBien.startsWith(`${categoryCode}-${areaA.siteCode}-2024-`),
      )
      .map((asset) => Number(asset.codeBien.split('-').pop()))
      .sort((a, b) => a - b);
    expect(sameKey).toHaveLength(2);
    expect(sameKey[1]).toBe(sameKey[0] + 1);

    const audits = await harness.dataSource.query<
      { action: string; reference_externe: string; apres: string }[]
    >(
      `SELECT action, reference_externe, nouvelles_valeurs::text AS apres
       FROM journal_audit_biens WHERE reference_externe = $1`,
      [job.id],
    );
    expect(audits).toHaveLength(4);
    expect(audits.every((entry) => entry.action === 'IMPORT')).toBe(true);
    expect(audits[0].apres).toContain('codeBien');
    expect((await countImported()).assets).toBe(before.assets + 4);

    const read = await getJob(manager, job.id);
    expect(read).toEqual(job);
    await http(adminToken)
      .get(`${API}/import-export/jobs/${job.id}`)
      .expect(200);
    await http(limited.token)
      .get(`${API}/import-export/jobs/${job.id}`)
      .expect(404);
    await http(responsable.token)
      .get(`${API}/import-export/jobs/${job.id}`)
      .expect(403);
    await http(manager.token)
      .get(`${API}/import-export/jobs/${randomUUID()}`)
      .expect(404);
    await http(manager.token)
      .get(`${API}/import-export/jobs/pas-un-uuid`)
      .expect(400);

    const listed = await http(manager.token)
      .get(`${API}/biens`)
      .query({ limit: 100, search: first?.codeBien })
      .expect(200);
    expect(
      (listed.body as { data: { codeBien: string }[] }).data.map(
        (item) => item.codeBien,
      ),
    ).toContain(first?.codeBien);
  });

  it('annule tout en cas d’erreur hors mode partiel, importe les lignes valides en mode partiel', async () => {
    const before = await countImported();
    const good1 = row();
    const good2 = row();
    const bad = row({ categorie: 'INCONNUE' });
    const file = await biensFile([good1, bad, good2]);

    const refused = await runImport(manager, file, { mode: 'EXECUTION' });
    expect(refused).toMatchObject({
      statut: 'ECHEC',
      totalLignes: 3,
      lignesOk: 0,
      lignesErreur: 1,
    });
    expect(refused.rapportErreurs[0]).toMatchObject({
      ligne: 3,
      colonne: 'categorie',
    });
    expect(await countImported()).toEqual(before);

    const partial = await runImport(manager, file, {
      mode: 'EXECUTION',
      partiel: 'true',
    });
    expect(partial).toMatchObject({
      statut: 'PARTIEL',
      lignesOk: 2,
      lignesErreur: 1,
    });
    const stored = await importedAssets(partial.id);
    expect(stored.map((asset) => asset.numeroSerie).sort()).toEqual(
      [good1.numero_serie, good2.numero_serie].sort(),
    );
    expect((await countImported()).assets).toBe(before.assets + 2);

    const again = await runImport(manager, file, {
      mode: 'EXECUTION',
      partiel: 'true',
    });
    expect(again).toMatchObject({
      statut: 'ECHEC',
      lignesOk: 0,
      lignesErreur: 3,
    });
    expect(again.rapportErreurs.map((error) => error.colonne).sort()).toEqual([
      'categorie',
      'numero_serie',
      'numero_serie',
    ]);
    expect((await countImported()).assets).toBe(before.assets + 2);
  });

  it('applique le périmètre de sites de l’utilisateur', async () => {
    const before = await countImported();
    const file = await biensFile([
      row(),
      row({ site: areaB.siteCode, ...placeOf(areaB) }),
    ]);
    const job = await runImport(limited, file, {
      mode: 'EXECUTION',
      partiel: 'true',
    });
    expect(job).toMatchObject({ statut: 'PARTIEL', lignesOk: 1 });
    expect(job.rapportErreurs).toHaveLength(1);
    expect(job.rapportErreurs[0]).toMatchObject({
      ligne: 3,
      colonne: 'emplacement',
    });
    expect((await countImported()).assets).toBe(before.assets + 1);
    const stored = await importedAssets(job.id);
    expect(stored[0].codeBien).toContain(`-${areaA.siteCode}-`);

    const outside = await runImport(outsider, await biensFile([row()]), {
      mode: 'SIMULATION',
    });
    expect(outside).toMatchObject({ statut: 'ECHEC', lignesErreur: 1 });
  });

  it('réserve des codes distincts pour deux imports simultanés', async () => {
    const files = await Promise.all(
      [0, 1].map(() => biensFile(Array.from({ length: 30 }, () => row()))),
    );
    const responses = await Promise.all(
      files.map((file) =>
        importFile(manager, file, { mode: 'EXECUTION' }).expect(201),
      ),
    );
    const jobs = responses.map((response) => response.body as JobBody);
    expect(jobs.map((job) => job.statut)).toEqual(['TERMINE', 'TERMINE']);
    const codes = (await Promise.all(jobs.map((job) => importedAssets(job.id))))
      .flat()
      .map((asset) => asset.codeBien);
    expect(codes).toHaveLength(60);
    expect(new Set(codes).size).toBe(60);
    const sequences = codes
      .map((code) => Number(code.split('-').pop()))
      .sort((a, b) => a - b);
    expect(sequences[59] - sequences[0]).toBe(59);
  });

  // ------------------------------------------------------------ export des biens

  it('exporte les biens avec les filtres de la liste, dans le périmètre de l’utilisateur', async () => {
    const url = `${API}/import-export/biens/exporter`;
    await request(harness.app.getHttpServer()).get(url).expect(401);
    await http(agent.token).get(url).expect(403);

    const full = await download(manager.token, url);
    expect(full.type).toBe(XLSX);
    expect(full.headers['cache-control']).toBe('no-store');
    const rows = await sheetRows(full.body, 'Biens');
    const dbCount = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM biens_immos b
       JOIN emplacements e ON e.id = b.emplacement_id
       JOIN zones z ON z.id = e.zone_id
       JOIN localisations l ON l.id = z.localisation_id
       WHERE b.deleted_at IS NULL AND l.site_id = ANY($1::uuid[])`,
      [[areaA.siteId, areaB.siteId]],
    );
    expect(rows).toHaveLength(dbCount[0].n);
    expect(rows.map((item) => item.code_bien)).toEqual(
      [...rows.map((item) => String(item.code_bien))].sort(),
    );
    const formula = rows.find((item) => item.designation === FORMULA);
    expect(formula).toMatchObject({
      categorie: categoryCode,
      site: areaA.siteCode,
      localisation: areaA.localisationCode,
      zone: areaA.zoneCode,
      emplacement: areaA.placeCode,
      service: serviceCode,
      centre_cout: costCenterCode,
      fournisseur: supplierCode,
      statut: 'EN_SERVICE',
      date_acquisition: '2024-05-10',
      date_mise_en_service: '2024-05-20',
      valeur_acquisition: 1500,
      valeur_residuelle: 100.5,
      devise: 'XAF',
      mode_amortissement: 'LINEAIRE',
      duree_amortissement_mois: 36,
    });
    expect(formula?.code_barre).toBe(formula?.code_bien);
    const serialized = JSON.stringify(rows);
    expect(serialized).not.toMatch(/storage|chemin|hash/i);

    const filtered = await download(manager.token, url, {
      categorieId: category,
      siteId: areaB.siteId,
    });
    const onlyB = await sheetRows(filtered.body, 'Biens');
    expect(onlyB).toHaveLength(1);
    expect(onlyB[0].site).toBe(areaB.siteCode);

    const scoped = await sheetRows(
      (await download(limited.token, url)).body,
      'Biens',
    );
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((item) => item.site === areaA.siteCode)).toBe(true);
    const outsideFilter = await sheetRows(
      (await download(limited.token, url, { siteId: areaB.siteId })).body,
      'Biens',
    );
    expect(outsideFilter).toHaveLength(0);

    for (const reader of [auditor, responsable]) {
      const read = await sheetRows(
        (await download(reader.token, url)).body,
        'Biens',
      );
      expect(read.every((item) => item.site === areaA.siteCode)).toBe(true);
    }
    await http(manager.token).get(url).query({ categorieId: 'x' }).expect(400);
    await http(manager.token).get(url).query({ statut: 'FAUX' }).expect(400);
  });

  // ------------------------------------------------------------ amortissements

  it('exporte les amortissements d’un exercice', async () => {
    const url = `${API}/import-export/amortissements/exporter`;
    await request(harness.app.getHttpServer())
      .get(url)
      .query({ exercice: 2024 })
      .expect(401);
    await http(agent.token).get(url).query({ exercice: 2024 }).expect(403);
    await http(manager.token).get(url).expect(400);
    await http(manager.token).get(url).query({ exercice: 'abc' }).expect(400);
    await http(manager.token).get(url).query({ exercice: 1800 }).expect(400);

    await http(manager.token)
      .post(`${API}/amortissements/calculer`)
      .send({ exercice: 2024, simulation: false })
      .expect(200);

    const full = await download(manager.token, url, { exercice: 2024 });
    expect(full.type).toBe(XLSX);
    expect(full.headers['cache-control']).toBe('no-store');
    const rows = await sheetRows(full.body, 'Amortissements');
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.every((item) => item.exercice === 2024)).toBe(true);
    const sample = rows.find((item) => item.categorie === categoryCode);
    expect(sample).toMatchObject({ devise: 'XAF' });
    expect(typeof sample?.dotation).toBe('number');
    expect(typeof sample?.valeur_nette_comptable).toBe('number');
    const stored = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM amortissements_biens a
       JOIN biens_immos b ON b.id = a.bien_id
       JOIN emplacements e ON e.id = b.emplacement_id
       JOIN zones z ON z.id = e.zone_id
       JOIN localisations l ON l.id = z.localisation_id
       WHERE a.exercice = 2024 AND a.deleted_at IS NULL
         AND l.site_id = ANY($1::uuid[])`,
      [[areaA.siteId, areaB.siteId]],
    );
    expect(rows).toHaveLength(stored[0].n);
    const totals = await sheetRows(full.body, 'Totaux');
    expect(totals.length).toBeGreaterThan(0);

    const scoped = await sheetRows(
      (await download(limited.token, url, { exercice: 2024 })).body,
      'Amortissements',
    );
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.length).toBeLessThan(rows.length);
    expect(scoped.every((item) => item.site === areaA.siteCode)).toBe(true);
    const none = await sheetRows(
      (await download(manager.token, url, { exercice: 2019 })).body,
      'Amortissements',
    );
    expect(none).toHaveLength(0);
    const locked = await sheetRows(
      (await download(manager.token, url, { exercice: 2024, verrouille: true }))
        .body,
      'Amortissements',
    );
    expect(locked).toHaveLength(0);
  });

  // ------------------------------------------------------------ transfert

  it('exporte un transfert selon la visibilité du transfert', async () => {
    const asset = (await assetByDesignation(FORMULA))!;
    const created = await http(manager.token)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Réorganisation du bureau',
        emplacementDestinationId: areaA.otherPlaceId,
        lignes: [{ bienId: asset.id }],
      })
      .expect(201);
    const transfer = created.body as { id: string; reference: string };
    const url = `${API}/import-export/transferts/${transfer.id}/exporter`;

    await request(harness.app.getHttpServer()).get(url).expect(401);
    await http(agent.token).get(url).expect(403);
    await http(outsider.token).get(url).expect(404);
    await http(manager.token)
      .get(`${API}/import-export/transferts/${randomUUID()}/exporter`)
      .expect(404);
    await http(manager.token)
      .get(`${API}/import-export/transferts/pas-un-uuid/exporter`)
      .expect(400);

    for (const reader of [manager, auditor, limited]) {
      const file = await download(reader.token, url);
      expect(file.type).toBe(XLSX);
      expect(file.headers['content-disposition']).toContain(
        `transfert-${transfer.reference}`,
      );
      const header = await sheetRows(file.body, 'Bon de transfert');
      const fields = Object.fromEntries(
        header.map((item) => [item.champ, item.valeur]),
      );
      expect(fields['Référence']).toBe(transfer.reference);
      expect(fields['Motif']).toBe('Réorganisation du bureau');
      expect(fields['Nombre de biens']).toBe(1);
      const lines = await sheetRows(file.body, 'Biens');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({
        code_bien: asset.codeBien,
        designation: FORMULA,
      });
    }
  });

  // ------------------------------------------------------------ inventaire

  it('édite le rapport d’une campagne d’inventaire (synthèse, lignes, écarts)', async () => {
    const created = await http(manager.token)
      .post(`${API}/campagnes-inventaire`)
      .send({
        libelle: 'Inventaire import-export',
        dateDebut: '2026-12-01',
        dateFin: '2026-12-31',
        responsableId: manager.id,
        perimetres: [
          {
            siteId: areaA.siteId,
            localisationId: areaA.localisationId,
            zoneId: areaA.zoneId,
          },
        ],
      })
      .expect(201);
    const campaign = created.body as {
      id: string;
      code: string;
      version: number;
    };
    const url = `${API}/campagnes-inventaire/${campaign.id}/rapport`;
    await request(harness.app.getHttpServer()).get(url).expect(401);
    await http(agent.token).get(url).expect(403);
    await http(outsider.token).get(url).expect(404);

    const draft = await download(manager.token, url);
    expect(await sheetRows(draft.body, 'Lignes')).toHaveLength(0);

    await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/demarrer`)
      .send({ version: campaign.version })
      .expect(201);
    const assets = await harness.dataSource.query<
      { codeBien: string; id: string }[]
    >(
      `SELECT b.code_bien AS "codeBien", b.id
       FROM biens_immos b
       JOIN emplacements e ON e.id = b.emplacement_id
       WHERE e.zone_id = $1 AND b.deleted_at IS NULL
       ORDER BY b.code_bien`,
      [areaA.zoneId],
    );
    expect(assets.length).toBeGreaterThanOrEqual(3);
    await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
      .send({
        codeBarre: assets[0].codeBien,
        emplacementConstateId: areaA.placeId,
        etatConstate: 'BON',
      })
      .expect(201);
    await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
      .send({
        codeBarre: assets[1].codeBien,
        emplacementConstateId: areaA.otherPlaceId,
      })
      .expect(201);

    for (const reader of [manager, auditor, limited]) {
      const file = await download(reader.token, url);
      expect(file.type).toBe(XLSX);
      expect(file.headers['content-disposition']).toContain(
        `rapport-inventaire-${campaign.code}`,
      );
      const summary = Object.fromEntries(
        (await sheetRows(file.body, 'Synthèse')).map((item) => [
          item.champ,
          item.valeur,
        ]),
      );
      expect(summary['Campagne']).toBe(campaign.code);
      expect(summary['Statut']).toBe('EN_COURS');
      expect(summary['Biens attendus']).toBe(assets.length);
      expect(summary['Biens traités']).toBe(2);
      const lines = await sheetRows(file.body, 'Lignes');
      expect(lines).toHaveLength(assets.length);
      expect(lines.map((item) => item.code_bien)).toEqual(
        expect.arrayContaining(assets.map((item) => item.codeBien)),
      );
      const gaps = await sheetRows(file.body, 'Écarts');
      expect(gaps.length).toBeGreaterThanOrEqual(1);
      expect(gaps.every((item) => item.statut_ligne !== 'TROUVE')).toBe(true);
      expect(JSON.stringify(lines)).not.toMatch(/storage|chemin|hash/i);
    }
  });

  // ------------------------------------------------------------ helpers

  function http(token: string) {
    const server = harness.app.getHttpServer();
    const authorize = (builder: request.Test) =>
      builder.set('Authorization', `Bearer ${token}`);
    return {
      get: (url: string) => authorize(request(server).get(url)),
      post: (url: string) => authorize(request(server).post(url)),
    };
  }

  async function download(
    token: string,
    url: string,
    query: Record<string, unknown> = {},
  ) {
    const response = await http(token)
      .get(url)
      .query(query)
      .buffer(true)
      .parse(binary)
      .expect(200);
    return {
      body: response.body as Buffer,
      type: response.headers['content-type'],
      headers: response.headers as Record<string, string>,
    };
  }

  async function sheetText(buffer: Buffer, name: string): Promise<string> {
    const parts: string[] = [];
    for await (const sheetRow of readXlsxSheet(buffer, name)) {
      for (const cell of sheetRow.cells.values()) {
        if (cell.kind === 'text') {
          parts.push(cell.value);
        }
      }
    }
    return parts.join('\n');
  }

  interface ErrorBody {
    details: Record<string, unknown>;
  }

  function importFile(
    session: Session,
    file: Buffer,
    fields: Record<string, string | undefined>,
  ) {
    let builder = http(session.token).post(
      `${API}/import-export/biens/importer`,
    );
    for (const [name, value] of Object.entries(fields)) {
      if (value !== undefined) {
        builder = builder.field(name, value);
      }
    }
    return builder.attach('fichier', file, {
      filename: 'biens.xlsx',
      contentType: XLSX,
    });
  }

  async function runImport(
    session: Session,
    file: Buffer,
    fields: Record<string, string | undefined>,
  ): Promise<JobBody> {
    const response = await importFile(session, file, fields).expect(201);
    return response.body as JobBody;
  }

  async function getJob(session: Session, id: string): Promise<JobBody> {
    const response = await http(session.token)
      .get(`${API}/import-export/jobs/${id}`)
      .expect(200);
    return response.body as JobBody;
  }

  function row(overrides: Cells = {}): Cells {
    serial += 1;
    return {
      designation: `Import ${suffix} ${serial}`,
      categorie: categoryCode,
      site: areaA.siteCode,
      ...placeOf(areaA),
      date_acquisition: '2024-05-10',
      valeur_acquisition: 1500,
      marque: 'ACME',
      numero_serie: `IM-${suffix}-${serial}`,
      ...overrides,
    };
  }

  function placeOf(area: Area): Cells {
    return {
      localisation: area.localisationCode,
      zone: area.zoneCode,
      emplacement: area.placeCode,
    };
  }

  function biensFile(rows: Cells[]): Promise<Buffer> {
    const headers = BIENS_COLUMNS.map((column) => column.key);
    return workbookBuffer(
      'Biens',
      headers,
      rows.map((item) => headers.map((key) => item[key])),
    );
  }

  async function countImported(): Promise<{
    assets: number;
    barcodes: number;
    audits: number;
    sequences: number;
  }> {
    const [counts] = await harness.dataSource.query<
      {
        assets: number;
        barcodes: number;
        audits: number;
        sequences: number;
      }[]
    >(
      `SELECT (SELECT count(*)::int FROM biens_immos) AS assets,
              (SELECT count(*)::int FROM codes_barres) AS barcodes,
              (SELECT count(*)::int FROM journal_audit_biens) AS audits,
              (SELECT COALESCE(sum(derniere_valeur), 0)::int FROM sequences_codes) AS sequences`,
    );
    return counts;
  }

  interface Stored {
    id: string;
    codeBien: string;
    designation: string;
    statut: string;
    etat: string;
    devise: string;
    marque: string | null;
    numeroSerie: string | null;
    numeroFacture: string | null;
    valeurAcquisition: string;
    valeurResiduelle: string;
    dateAcquisition: string;
    dateMiseEnService: string | null;
    garantieFin: string | null;
    modeAmortissement: string;
    dureeAmortissementMois: number | null;
    barcode: string | null;
  }

  async function importedAssets(jobId: string): Promise<Stored[]> {
    return harness.dataSource.query<Stored[]>(
      `SELECT b.id, b.code_bien AS "codeBien", b.designation, b.statut, b.etat,
              b.devise, b.marque, b.numero_serie AS "numeroSerie",
              b.numero_facture AS "numeroFacture",
              b.valeur_acquisition::text AS "valeurAcquisition",
              b.valeur_residuelle::text AS "valeurResiduelle",
              to_char(b.date_acquisition, 'YYYY-MM-DD') AS "dateAcquisition",
              to_char(b.date_mise_en_service, 'YYYY-MM-DD') AS "dateMiseEnService",
              to_char(b.garantie_fin, 'YYYY-MM-DD') AS "garantieFin",
              b.mode_amortissement AS "modeAmortissement",
              b.duree_amortissement_mois AS "dureeAmortissementMois",
              cb.valeur AS barcode
       FROM biens_immos b
       JOIN journal_audit_biens j ON j.bien_id = b.id AND j.reference_externe = $1
       LEFT JOIN codes_barres cb ON cb.bien_id = b.id AND cb.actif
       ORDER BY b.code_bien`,
      [jobId],
    );
  }

  async function assetByDesignation(
    designation: string,
  ): Promise<{ id: string; codeBien: string } | undefined> {
    const rows = await harness.dataSource.query<
      { id: string; codeBien: string }[]
    >(
      `SELECT id, code_bien AS "codeBien" FROM biens_immos
       WHERE designation = $1 AND deleted_at IS NULL`,
      [designation],
    );
    return rows[0];
  }

  async function setSetting(key: string, value: unknown): Promise<void> {
    await harness.dataSource.query(
      `UPDATE parametres SET valeur = $2::jsonb WHERE cle = $1`,
      [key, JSON.stringify(value)],
    );
    harness.app.get(SettingsService).invalidate();
  }

  async function createArea(tag: string): Promise<Area> {
    const siteCode = `I8${tag}${suffix}`;
    const siteId = await insertSite(harness.dataSource, siteCode);
    const localisationCode = `L${tag}${suffix}`;
    const location = await http(adminToken)
      .post(`${API}/localisations`)
      .send({ code: localisationCode, nom: `Lieu ${tag}`, siteId })
      .expect(201);
    const zoneCode = `Z${tag}${suffix}`;
    const zone = await http(adminToken)
      .post(`${API}/zones`)
      .send({
        code: zoneCode,
        nom: `Zone ${tag}`,
        localisationId: (location.body as { id: string }).id,
      })
      .expect(201);
    const zoneId = (zone.body as { id: string }).id;
    const place = async (code: string) => {
      const response = await http(adminToken)
        .post(`${API}/emplacements`)
        .send({ code, nom: `Emplacement ${code}`, zoneId })
        .expect(201);
      return (response.body as { id: string }).id;
    };
    const placeCode = `P${tag}${suffix}`;
    return {
      siteId,
      siteCode,
      localisationId: (location.body as { id: string }).id,
      localisationCode,
      zoneId,
      zoneCode,
      placeId: await place(placeCode),
      placeCode,
      otherPlaceId: await place(`Q${tag}${suffix}`),
    };
  }

  async function createCategory(
    tag: string,
    code: string,
    extra: Record<string, unknown>,
  ): Promise<string> {
    const family = await http(adminToken)
      .post(`${API}/familles-biens`)
      .send({ code: `F8${tag}${suffix}`, libelle: 'Famille', nature: 'AUTRE' })
      .expect(201);
    const created = await http(adminToken)
      .post(`${API}/categories-biens`)
      .send({
        code,
        libelle: `Catégorie ${code}`,
        familleId: (family.body as { id: string }).id,
        prefixeCode: code,
        ...extra,
      })
      .expect(201);
    return (created.body as { id: string }).id;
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
    return {
      token: session.tokens.accessToken,
      id: (created.body as { id: string }).id,
    };
  }
});
