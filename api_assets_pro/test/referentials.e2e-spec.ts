import { INestApplication } from '@nestjs/common';
import { Logger as TypeOrmLogger } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { runDemoSeed } from '../src/database/seeds/demo-seed';
import { SettingsService } from '../src/modules/settings/settings.service';
import { SETTING_KEYS } from '../src/modules/settings/setting-keys';
import {
  API,
  bearer,
  createTestApp,
  generatePassword,
  loginWithPasswordChanged,
  resetAndSeed,
  roleIdByCode,
  TestApp,
  uniqueEmail,
} from './utils/security-fixtures';

interface Session {
  accessToken: string;
  userId: string;
}

describe('Référentiels (e2e)', () => {
  let harness: TestApp;
  let admin: Session;
  let auditeur: Session;
  let agent: Session;
  let gestionnaire: Session;

  beforeAll(async () => {
    harness = await createTestApp();
    const seeded = await resetAndSeed(harness.dataSource);
    const adminSession = await loginWithPasswordChanged(
      harness.app,
      seeded.email,
      seeded.password,
    );
    admin = {
      accessToken: adminSession.tokens.accessToken,
      userId: (await me(harness.app, adminSession.tokens.accessToken)).id,
    };
    auditeur = await userWithRole(harness, admin.accessToken, 'AUDITEUR');
    agent = await userWithRole(harness, admin.accessToken, 'AGENT_INVENTAIRE');
    gestionnaire = await userWithRole(
      harness,
      admin.accessToken,
      'GESTIONNAIRE_PATRIMOINE',
    );
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it('crée la chaîne géographique, refuse la suppression tant qu’elle est utilisée, puis réutilise le code', async () => {
    const site = await http(harness.app, admin.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'dla 02', nom: 'Douala annexe', ville: 'Douala' })
      .expect(201);
    const createdSite = site.body as { id: string; code: string };
    expect(createdSite.code).toBe('DLA02');
    expect(createdSite.id.charAt(14)).toBe('7');

    await http(harness.app, admin.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'DLA02', nom: 'Doublon' })
      .expect(409);

    const localisation = await http(harness.app, admin.accessToken)
      .post(`${API}/localisations`)
      .send({
        code: 'BAT01',
        nom: 'Bâtiment A',
        type: 'BATIMENT',
        siteId: site.body.id,
      })
      .expect(201);
    const zone = await http(harness.app, admin.accessToken)
      .post(`${API}/zones`)
      .send({
        code: 'ZN01',
        nom: 'Accueil',
        localisationId: localisation.body.id,
      })
      .expect(201);
    const place = await http(harness.app, admin.accessToken)
      .post(`${API}/emplacements`)
      .send({
        code: 'BUR01',
        nom: 'Bureau 1',
        type: 'BUREAU',
        zoneId: zone.body.id,
        capacite: 2,
      })
      .expect(201);

    const blocked = await http(harness.app, admin.accessToken)
      .delete(`${API}/sites/${site.body.id as string}`)
      .expect(409);
    expect(blocked.body.details.code).toBe('RESSOURCE_UTILISEE');
    expect(blocked.body.details.dependances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: 'localisations', nombre: 1 }),
      ]),
    );

    await http(harness.app, admin.accessToken)
      .delete(`${API}/emplacements/${place.body.id as string}`)
      .expect(204);
    await http(harness.app, admin.accessToken)
      .post(`${API}/emplacements`)
      .send({ code: 'bur01', nom: 'Bureau recréé', zoneId: zone.body.id })
      .expect(201);

    await http(harness.app, admin.accessToken)
      .delete(`${API}/zones/${zone.body.id as string}`)
      .expect(409);
    await http(harness.app, admin.accessToken)
      .delete(
        `${API}/emplacements/${
          (
            await http(harness.app, admin.accessToken)
              .get(`${API}/emplacements`)
              .query({ zoneId: zone.body.id })
              .expect(200)
          ).body.data[0].id as string
        }`,
      )
      .expect(204);
    await http(harness.app, admin.accessToken)
      .delete(`${API}/zones/${zone.body.id as string}`)
      .expect(204);
    await http(harness.app, admin.accessToken)
      .delete(`${API}/localisations/${localisation.body.id as string}`)
      .expect(204);
    const restoredZone = await http(harness.app, admin.accessToken)
      .post(`${API}/zones/${zone.body.id as string}/restore`)
      .expect(409);
    expect(restoredZone.body.details.code).toBe('PARENT_SUPPRIME');
  });

  it('autorise la lecture et refuse l’écriture selon le rôle', async () => {
    await http(harness.app, auditeur.accessToken)
      .get(`${API}/sites`)
      .expect(200);
    await http(harness.app, auditeur.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'AUD1', nom: 'Interdit' })
      .expect(403);
    await http(harness.app, agent.accessToken)
      .post(`${API}/fournisseurs`)
      .send({ code: 'AG1', raisonSociale: 'Interdit' })
      .expect(403);
    await http(harness.app, agent.accessToken)
      .get(`${API}/familles-biens`)
      .expect(200);

    const created = await http(harness.app, gestionnaire.accessToken)
      .post(`${API}/centres-couts`)
      .send({ code: 'gest-01', libelle: 'Gestion' })
      .expect(201);
    expect(created.body.code).toBe('GEST-01');
    await http(harness.app, gestionnaire.accessToken)
      .patch(`${API}/centres-couts/${created.body.id as string}`)
      .send({ libelle: 'Gestion modifié' })
      .expect(200);
    await http(harness.app, auditeur.accessToken)
      .patch(`${API}/centres-couts/${created.body.id as string}`)
      .send({ libelle: 'Non' })
      .expect(403);
  });

  it('masque les sites hors périmètre et filtre les listes', async () => {
    const visible = await http(harness.app, admin.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'VIS01', nom: 'Visible' })
      .expect(201);
    const hidden = await http(harness.app, admin.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'HID01', nom: 'Caché' })
      .expect(201);
    const limited = await userWithRole(harness, admin.accessToken, 'AUDITEUR', [
      visible.body.id as string,
    ]);
    const list = await http(harness.app, limited.accessToken)
      .get(`${API}/sites`)
      .expect(200);
    const codes = (list.body.data as { code: string }[]).map(
      (site) => site.code,
    );
    expect(codes).toEqual(['VIS01']);
    await http(harness.app, limited.accessToken)
      .get(`${API}/sites/${hidden.body.id as string}`)
      .expect(404);
    await http(harness.app, admin.accessToken)
      .get(`${API}/sites/${hidden.body.id as string}`)
      .expect(200);
  });

  it('renvoie l’arborescence en trois requêtes', async () => {
    const site = await http(harness.app, admin.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'ARB01', nom: 'Arbre' })
      .expect(201);
    const localisation = await http(harness.app, admin.accessToken)
      .post(`${API}/localisations`)
      .send({ code: 'BAT', nom: 'Bâtiment', siteId: site.body.id })
      .expect(201);
    const zone = await http(harness.app, admin.accessToken)
      .post(`${API}/zones`)
      .send({
        code: 'Z',
        nom: 'Zone',
        localisationId: localisation.body.id,
      })
      .expect(201);
    await http(harness.app, admin.accessToken)
      .post(`${API}/emplacements`)
      .send({ code: 'P', nom: 'Place', zoneId: zone.body.id })
      .expect(201);

    const queries: string[] = [];
    const previous = harness.dataSource.logger;
    harness.dataSource.logger = capturingLogger(queries);
    const tree = await http(harness.app, admin.accessToken)
      .get(`${API}/sites/${site.body.id as string}/arborescence`)
      .expect(200);
    harness.dataSource.logger = previous;

    expect(queries.filter((sql) => sql.includes('arborescence-'))).toHaveLength(
      3,
    );
    expect(tree.body.nombreEnfants).toBe(1);
    expect(tree.body.localisations[0].nombreEnfants).toBe(1);
    expect(tree.body.localisations[0].zones[0].emplacements[0].code).toBe('P');
    expect(tree.body.localisations[0].zones[0].nombreEnfants).toBe(1);
  });

  it('refuse un cycle de services et un déplacement de bien', async () => {
    const parent = await http(harness.app, admin.accessToken)
      .post(`${API}/services`)
      .send({ code: 'PARENT', nom: 'Parent' })
      .expect(201);
    const child = await http(harness.app, admin.accessToken)
      .post(`${API}/services`)
      .send({ code: 'ENFANT', nom: 'Enfant', parentId: parent.body.id })
      .expect(201);
    const cycle = await http(harness.app, admin.accessToken)
      .patch(`${API}/services/${parent.body.id as string}`)
      .send({ parentId: child.body.id })
      .expect(409);
    expect(cycle.body.details.code).toBe('CYCLE_SERVICE');

    const site = await http(harness.app, admin.accessToken)
      .post(`${API}/sites`)
      .send({ code: 'MOV01', nom: 'Mouvement' })
      .expect(201);
    const localisation = await http(harness.app, admin.accessToken)
      .post(`${API}/localisations`)
      .send({ code: 'L', nom: 'Lieu', siteId: site.body.id })
      .expect(201);
    const origin = await http(harness.app, admin.accessToken)
      .post(`${API}/zones`)
      .send({ code: 'A', nom: 'A', localisationId: localisation.body.id })
      .expect(201);
    const target = await http(harness.app, admin.accessToken)
      .post(`${API}/zones`)
      .send({ code: 'B', nom: 'B', localisationId: localisation.body.id })
      .expect(201);
    const place = await http(harness.app, admin.accessToken)
      .post(`${API}/emplacements`)
      .send({ code: 'E', nom: 'Emplacement', zoneId: origin.body.id })
      .expect(201);
    const family = await http(harness.app, admin.accessToken)
      .post(`${API}/familles-biens`)
      .send({
        code: 'NAT',
        libelle: 'Nature',
        nature: 'MATERIEL_INFORMATIQUE',
      })
      .expect(201);
    const category = await http(harness.app, admin.accessToken)
      .post(`${API}/categories-biens`)
      .send({
        code: 'CAT',
        libelle: 'Catégorie',
        familleId: family.body.id,
        prefixeCode: 'CAT',
        dureeAmortissementDefautMois: 36,
        tauxDefaut: 20,
      })
      .expect(201);
    await harness.dataSource.query(
      `INSERT INTO biens_immos (
         code_bien, designation, categorie_id, emplacement_id, date_acquisition,
         valeur_acquisition, devise, mode_amortissement
       ) VALUES ('CAT-MOV-1', 'Poste', $1, $2, '2026-01-01', 1000, 'XAF', 'LINEAIRE')`,
      [category.body.id, place.body.id],
    );
    const move = await http(harness.app, admin.accessToken)
      .patch(`${API}/emplacements/${place.body.id as string}`)
      .send({ zoneId: target.body.id })
      .expect(409);
    expect(move.body.details.code).toBe('PARENT_AVEC_BIENS');
    await harness.dataSource.query(
      `DELETE FROM biens_immos WHERE code_bien = 'CAT-MOV-1'`,
    );
  });

  it('valide les paramètres et invalide le cache', async () => {
    const settings = harness.app.get(SettingsService);
    await settings.get(SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN);

    await http(harness.app, admin.accessToken)
      .put(`${API}/parametres/cle_inconnue`)
      .send({ valeur: 'XAF' })
      .expect(404);
    await http(harness.app, admin.accessToken)
      .put(`${API}/parametres/devise_defaut`)
      .send({ valeur: 'euro' })
      .expect(422);
    await http(harness.app, auditeur.accessToken)
      .put(`${API}/parametres/devise_defaut`)
      .send({ valeur: 'EUR' })
      .expect(403);

    const updated = await http(harness.app, admin.accessToken)
      .put(`${API}/parametres/${SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN}`)
      .send({ valeur: 42 })
      .expect(200);
    expect(updated.body.valeur).toBe(42);
    await expect(
      settings.get(SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN),
    ).resolves.toBe(42);

    await harness.dataSource.query(
      `UPDATE parametres SET modifiable = false WHERE cle = 'devise_defaut'`,
    );
    const locked = await http(harness.app, admin.accessToken)
      .put(`${API}/parametres/devise_defaut`)
      .send({ valeur: 'EUR' })
      .expect(409);
    expect(locked.body.details.code).toBe('PARAMETRE_NON_MODIFIABLE');
    await harness.dataSource.query(
      `UPDATE parametres SET modifiable = true WHERE cle = 'devise_defaut'`,
    );
    await http(harness.app, admin.accessToken)
      .put(`${API}/parametres/${SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN}`)
      .send({ valeur: 15 })
      .expect(200);
  });

  it('rattache au créateur non administrateur le site qu’il vient de créer', async () => {
    const code = `G${Date.now().toString(36).slice(-6).toUpperCase()}`;
    const created = await http(harness.app, gestionnaire.accessToken)
      .post(`${API}/sites`)
      .send({ code, nom: 'Site du gestionnaire' })
      .expect(201);
    await http(harness.app, gestionnaire.accessToken)
      .get(`${API}/sites/${created.body.id as string}`)
      .expect(200);
  });

  it('rejoue le jeu de démonstration sans doublon', async () => {
    const before = await demoCounts(harness);
    await runDemoSeed(harness.dataSource, { nodeEnv: 'test' });
    const first = await demoCounts(harness);
    await runDemoSeed(harness.dataSource, { nodeEnv: 'test' });
    const second = await demoCounts(harness);
    expect(second).toEqual(first);
    expect(first.sites).toBe(before.sites + 2);
    expect(first.services).toBe(before.services + 4);
    expect(first.families).toBe(before.families + 4);
    expect(first.assets).toBe(before.assets + 12);
  });
});

function http(app: INestApplication<App>, token: string) {
  return {
    get: (url: string) =>
      request(app.getHttpServer())
        .get(url)
        .set(...bearer({ accessToken: token })),
    post: (url: string) =>
      request(app.getHttpServer())
        .post(url)
        .set(...bearer({ accessToken: token })),
    patch: (url: string) =>
      request(app.getHttpServer())
        .patch(url)
        .set(...bearer({ accessToken: token })),
    put: (url: string) =>
      request(app.getHttpServer())
        .put(url)
        .set(...bearer({ accessToken: token })),
    delete: (url: string) =>
      request(app.getHttpServer())
        .delete(url)
        .set(...bearer({ accessToken: token })),
  };
}

async function me(
  app: INestApplication<App>,
  token: string,
): Promise<{ id: string }> {
  const response = await request(app.getHttpServer())
    .get(`${API}/auth/me`)
    .set(...bearer({ accessToken: token }))
    .expect(200);
  return response.body as { id: string };
}

async function userWithRole(
  harness: TestApp,
  adminToken: string,
  roleCode: string,
  siteIds: string[] = [],
): Promise<Session> {
  const password = generatePassword();
  const email = uniqueEmail(roleCode.toLowerCase());
  const roleId = await roleIdByCode(harness.dataSource, roleCode);
  await request(harness.app.getHttpServer())
    .post(`${API}/users`)
    .set(...bearer({ accessToken: adminToken }))
    .send({
      nom: 'Test',
      prenom: roleCode,
      email,
      motDePasse: password,
      roleIds: [roleId],
      siteIds,
    })
    .expect(201);
  const session = await loginWithPasswordChanged(harness.app, email, password);
  return {
    accessToken: session.tokens.accessToken,
    userId: (await me(harness.app, session.tokens.accessToken)).id,
  };
}

function capturingLogger(queries: string[]): TypeOrmLogger {
  return {
    logQuery(query: string) {
      queries.push(query);
    },
    logQueryError() {
      return undefined;
    },
    logQuerySlow() {
      return undefined;
    },
    logSchemaBuild() {
      return undefined;
    },
    logMigration() {
      return undefined;
    },
    log() {
      return undefined;
    },
  };
}

async function demoCounts(harness: TestApp): Promise<{
  sites: number;
  services: number;
  families: number;
  assets: number;
}> {
  const [row] = await harness.dataSource.query<
    { sites: number; services: number; families: number; assets: number }[]
  >(
    `SELECT
       (SELECT count(*)::int FROM sites WHERE deleted_at IS NULL AND code IN ('DLA01', 'YDE01')) AS sites,
       (SELECT count(*)::int FROM services WHERE deleted_at IS NULL AND code IN ('DIR', 'DAF', 'DSI', 'LOG')) AS services,
       (SELECT count(*)::int FROM famille_biens WHERE deleted_at IS NULL AND code IN ('INFO', 'MOBI', 'VEHI', 'IMME')) AS families,
       (SELECT count(*)::int FROM biens_immos WHERE deleted_at IS NULL AND numero_serie LIKE 'DEMO-%') AS assets`,
  );
  return row;
}
