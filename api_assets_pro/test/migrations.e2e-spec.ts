import { DataSource, QueryFailedError, QueryRunner } from 'typeorm';
import { SafeTypeOrmLogger } from '../src/database/safe-typeorm.logger';
import { buildDataSourceOptions } from '../src/database/typeorm.options';
import { testDatabaseConfig } from './test-env';

const EXPECTED_TABLES = [
  'amortissements_biens',
  'biens_documents',
  'biens_immos',
  'categorie_biens',
  'centres_couts',
  'codes_barres',
  'documents',
  'emplacements',
  'famille_biens',
  'fournisseurs',
  'import_jobs',
  'inventaires',
  'jetons_reinitialisation',
  'journal_audit_biens',
  'parametres',
  'permissions',
  'refresh_tokens',
  'roles',
  'roles_permissions',
  'sequences_codes',
  'services',
  'services_centres_couts',
  'sites',
  'transferts_biens',
  'transferts_biens_lignes',
  'transferts_documents',
  'users',
  'users_roles',
  'users_sites',
  'zones',
];

const SOFT_DELETE_UNIQUE_INDEXES = [
  'uq_users_email',
  'uq_users_matricule',
  'uq_roles_code',
  'uq_permissions_code',
  'uq_sites_code',
  'uq_zones_site_id_code',
  'uq_emplacements_zone_id_code',
  'uq_services_code',
  'uq_centres_couts_code',
  'uq_fournisseurs_code',
  'uq_famille_biens_code',
  'uq_categorie_biens_code',
  'uq_categorie_biens_prefixe_code',
  'uq_biens_immos_code_bien',
  'uq_documents_nom_stockage',
  'uq_transferts_biens_reference',
  'uq_amortissements_biens_bien_id_exercice',
  'uq_parametres_cle',
];

describe('Migrations (e2e)', () => {
  let dataSource: DataSource;

  async function scalar<T>(
    sql: string,
    parameters: unknown[] = [],
  ): Promise<T> {
    const rows: Record<string, T>[] = await dataSource.query(sql, parameters);
    return Object.values(rows[0])[0];
  }

  function tableCount(): Promise<number> {
    return scalar<number>(
      `SELECT count(*)::int FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'migrations'`,
    );
  }

  async function tableNames(): Promise<string[]> {
    const rows: { table_name: string }[] = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'migrations'
       ORDER BY table_name`,
    );
    return rows.map((row) => row.table_name);
  }

  async function indexDefinition(name: string): Promise<string | undefined> {
    const rows: { indexdef: string }[] = await dataSource.query(
      `SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = $1`,
      [name],
    );
    return rows[0]?.indexdef;
  }

  /** Runs statements in a transaction that is always rolled back, leaving the schema empty. */
  async function inRolledBackTransaction(
    work: (runner: QueryRunner) => Promise<void>,
  ): Promise<void> {
    const runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await work(runner);
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  }

  async function columnNames(table: string): Promise<string[]> {
    const rows: { column_name: string }[] = await dataSource.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1`,
      [table],
    );
    return rows.map((row) => row.column_name);
  }

  async function sqlState(
    promise: Promise<unknown>,
  ): Promise<string | undefined> {
    try {
      await promise;
    } catch (error) {
      expect(error).toBeInstanceOf(QueryFailedError);
      return (error as QueryFailedError & { driverError: { code?: string } })
        .driverError.code;
    }
    return undefined;
  }

  beforeAll(async () => {
    // Several tests expect SQL errors: keep TypeORM from logging them.
    dataSource = new DataSource({
      ...buildDataSourceOptions(testDatabaseConfig()),
      logging: false,
      logger: new SafeTypeOrmLogger(false),
    });
    await dataSource.initialize();
    await dataSource.query('DROP SCHEMA public CASCADE');
    await dataSource.query('CREATE SCHEMA public');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('part d’une base vide', async () => {
    expect(await tableCount()).toBe(0);
  });

  describe('premier run', () => {
    beforeAll(async () => {
      const executed = await dataSource.runMigrations({ transaction: 'each' });
      expect(executed.map((migration) => migration.name)).toEqual([
        'InitialSchema1795566807464',
        'AlignSecurityColumns1795572000000',
        'UseUuidV7Defaults1795600000000',
        'UniqueCategoryCodePrefix1795601000000',
        'SyncSystemRolesMatrix1795602000000',
        'UniqueAssetSerial1795603000000',
        'InventoryGapTracking1795604000000',
        'SimplifyInventoryAndPlaces1795605000000',
      ]);
    });

    it('remplace les campagnes par la table inventaires', async () => {
      expect(await tableNames()).not.toContain('campagnes_inventaire');
      expect(await tableNames()).not.toContain('localisations');
      expect(await columnNames('inventaires')).toEqual(
        expect.arrayContaining([
          'bien_id',
          'utilisateur_id',
          'etat_constate',
          'emplacement_constate_id',
          'constate_le',
        ]),
      );
      expect(await columnNames('zones')).toContain('site_id');
      expect(await columnNames('zones')).not.toContain('localisation_id');
    });

    it('aligne les colonnes de sécurité sur la spécification (§4.1)', async () => {
      expect(await columnNames('users')).toEqual(
        expect.arrayContaining(['tentatives_echec', 'verrouille_jusqu_a']),
      );
      expect(await columnNames('users')).not.toContain('tentatives_echouees');
      expect(await columnNames('jetons_reinitialisation')).toEqual(
        expect.arrayContaining([
          'user_id',
          'token_hash',
          'expires_at',
          'utilise_le',
          'ip',
        ]),
      );
      expect(
        await indexDefinition('uq_jetons_reinitialisation_token_hash'),
      ).toBe(
        'CREATE UNIQUE INDEX uq_jetons_reinitialisation_token_hash ON public.jetons_reinitialisation USING btree (token_hash)',
      );
    });

    it('crée exactement les 30 tables attendues', async () => {
      expect(await tableCount()).toBe(30);
      expect(await tableNames()).toEqual(EXPECTED_TABLES);
    });

    it('crée les index uniques partiels WHERE deleted_at IS NULL', async () => {
      for (const name of SOFT_DELETE_UNIQUE_INDEXES) {
        const definition = await indexDefinition(name);
        expect({ name, definition }).toEqual({
          name,
          definition: expect.stringMatching(
            /^CREATE UNIQUE INDEX .* WHERE \(deleted_at IS NULL\)$/,
          ),
        });
      }
    });

    it('crée l’index unique partiel sur le code-barres actif', async () => {
      expect(await indexDefinition('uq_codes_barres_bien_id_actif')).toBe(
        'CREATE UNIQUE INDEX uq_codes_barres_bien_id_actif ON public.codes_barres USING btree (bien_id) WHERE ((actif = true) AND (deleted_at IS NULL))',
      );
    });

    it('active pg_trgm et indexe biens_immos.designation en trigramme', async () => {
      expect(
        await scalar<number>(
          `SELECT count(*)::int FROM pg_extension WHERE extname = 'pg_trgm'`,
        ),
      ).toBe(1);
      expect(await indexDefinition('idx_biens_immos_designation_trgm')).toBe(
        'CREATE INDEX idx_biens_immos_designation_trgm ON public.biens_immos USING gin (designation gin_trgm_ops)',
      );
    });

    it('crée les contraintes CHECK sur les montants et les énumérations', async () => {
      const rows: { conname: string }[] = await dataSource.query(
        `SELECT conname FROM pg_constraint
         WHERE contype = 'c' AND conrelid = 'public.biens_immos'::regclass`,
      );
      expect(rows.map((row) => row.conname)).toEqual(
        expect.arrayContaining([
          'chk_biens_immos_valeur_acquisition',
          'chk_biens_immos_valeur_residuelle',
          'chk_biens_immos_valeur_cession',
          'chk_biens_immos_etat',
          'chk_biens_immos_statut',
          'chk_biens_immos_mode_amortissement',
        ]),
      );
      expect(
        await scalar<number>(
          `SELECT count(*)::int FROM pg_constraint
           WHERE contype = 'c' AND connamespace = 'public'::regnamespace`,
        ),
      ).toBeGreaterThanOrEqual(50);
    });

    it('crée les FK circulaires users ↔ services en DEFERRABLE INITIALLY DEFERRED', async () => {
      const rows: {
        conname: string;
        condeferrable: boolean;
        condeferred: boolean;
      }[] = await dataSource.query(
        `SELECT conname, condeferrable, condeferred FROM pg_constraint
           WHERE conname IN ('fk_users_service_id', 'fk_services_responsable_id')
           ORDER BY conname`,
      );
      expect(rows).toEqual([
        {
          conname: 'fk_services_responsable_id',
          condeferrable: true,
          condeferred: true,
        },
        {
          conname: 'fk_users_service_id',
          condeferrable: true,
          condeferred: true,
        },
      ]);
    });

    it('indexe toutes les clés étrangères', async () => {
      const unindexed: unknown[] = await dataSource.query(
        `SELECT c.conname FROM pg_constraint c
         WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
           AND NOT EXISTS (
             SELECT 1 FROM pg_index i
             WHERE i.indrelid = c.conrelid
               AND (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey
           )`,
      );
      expect(unindexed).toEqual([]);
    });

    it('permet de créer un utilisateur et son service dans la même transaction', async () => {
      await inRolledBackTransaction(async (runner) => {
        const userId = '00000000-0000-4000-8000-000000000001';
        const serviceId = '00000000-0000-4000-8000-000000000002';
        await runner.query(
          `INSERT INTO users (id, nom, prenom, email, mot_de_passe_hash, service_id)
           VALUES ($1, 'Kouassi', 'Awa', 'awa@example.com', 'hash', $2)`,
          [userId, serviceId],
        );
        await runner.query(
          `INSERT INTO services (id, code, nom, responsable_id) VALUES ($1, 'DSI', 'Informatique', $2)`,
          [serviceId, userId],
        );
        await expect(
          runner.query('SET CONSTRAINTS ALL IMMEDIATE'),
        ).resolves.toBeDefined();
      });
    });

    it('refuse une FK circulaire orpheline au moment de la validation', async () => {
      await inRolledBackTransaction(async (runner) => {
        await runner.query(
          `INSERT INTO users (nom, prenom, email, mot_de_passe_hash, service_id)
           VALUES ('Kouassi', 'Awa', 'awa@example.com', 'hash', '00000000-0000-4000-8000-0000000000ff')`,
        );
        expect(
          await sqlState(runner.query('SET CONSTRAINTS ALL IMMEDIATE')),
        ).toBe('23503');
      });
    });

    it('applique une unicité insensible à la casse, libérée par la suppression logique', async () => {
      await inRolledBackTransaction(async (runner) => {
        await runner.query(
          `INSERT INTO sites (code, nom) VALUES ('ABJ', 'Abidjan')`,
        );
        await runner.query('SAVEPOINT doublon');
        expect(
          await sqlState(
            runner.query(
              `INSERT INTO sites (code, nom) VALUES ('abj', 'Abidjan bis')`,
            ),
          ),
        ).toBe('23505');
        await runner.query('ROLLBACK TO SAVEPOINT doublon');

        await runner.query(
          `UPDATE sites SET deleted_at = now() WHERE code = 'ABJ'`,
        );
        await expect(
          runner.query(
            `INSERT INTO sites (code, nom) VALUES ('abj', 'Abidjan')`,
          ),
        ).resolves.toBeDefined();
      });
    });

    it('refuse un montant négatif et un statut hors énumération', async () => {
      await inRolledBackTransaction(async (runner) => {
        const [famille]: { id: string }[] = await runner.query(
          `INSERT INTO famille_biens (code, libelle, nature) VALUES ('INFO', 'Informatique', 'MATERIEL_INFORMATIQUE') RETURNING id`,
        );
        const [categorie]: { id: string }[] = await runner.query(
          `INSERT INTO categorie_biens (code, libelle, famille_id, prefixe_code) VALUES ('PC', 'Ordinateurs', $1, 'PC') RETURNING id`,
          [famille.id],
        );
        const insertAsset = (valeur: string, statut: string) =>
          runner.query(
            `INSERT INTO biens_immos (code_bien, designation, categorie_id, date_acquisition,
               valeur_acquisition, devise, mode_amortissement, statut)
             VALUES ('PC-0001', 'Ordinateur portable', $1, '2026-01-15', $2, 'XOF', 'LINEAIRE', $3)`,
            [categorie.id, valeur, statut],
          );

        await runner.query('SAVEPOINT controle');
        expect(await sqlState(insertAsset('-1', 'EN_STOCK'))).toBe('23514');
        await runner.query('ROLLBACK TO SAVEPOINT controle');
        expect(await sqlState(insertAsset('100', 'INCONNU'))).toBe('23514');
        await runner.query('ROLLBACK TO SAVEPOINT controle');
        await expect(insertAsset('100', 'EN_STOCK')).resolves.toBeDefined();
      });
    });

    it('protège le journal d’audit en ajout seul (UPDATE, DELETE, TRUNCATE)', async () => {
      await inRolledBackTransaction(async (runner) => {
        const [famille]: { id: string }[] = await runner.query(
          `INSERT INTO famille_biens (code, libelle, nature) VALUES ('MOB', 'Mobilier', 'MOBILIER_EQUIPEMENT') RETURNING id`,
        );
        const [categorie]: { id: string }[] = await runner.query(
          `INSERT INTO categorie_biens (code, libelle, famille_id, prefixe_code) VALUES ('BUR', 'Bureaux', $1, 'BUR') RETURNING id`,
          [famille.id],
        );
        const [bien]: { id: string }[] = await runner.query(
          `INSERT INTO biens_immos (code_bien, designation, categorie_id, date_acquisition,
             valeur_acquisition, devise, mode_amortissement)
           VALUES ('BUR-0001', 'Bureau', $1, '2026-01-15', '250000', 'XOF', 'LINEAIRE') RETURNING id`,
          [categorie.id],
        );
        await runner.query(
          `INSERT INTO journal_audit_biens (bien_id, action) VALUES ($1, 'CREATION')`,
          [bien.id],
        );

        await runner.query('SAVEPOINT audit');
        expect(
          await sqlState(
            runner.query(
              `UPDATE journal_audit_biens SET action = 'MODIFICATION'`,
            ),
          ),
        ).toBe('AP001');
        await runner.query('ROLLBACK TO SAVEPOINT audit');
        expect(
          await sqlState(runner.query('DELETE FROM journal_audit_biens')),
        ).toBe('AP001');
        await runner.query('ROLLBACK TO SAVEPOINT audit');
        expect(
          await sqlState(runner.query('TRUNCATE journal_audit_biens')),
        ).toBe('AP001');
      });
    });

    it('utilise uuidv7() comme défaut de chaque identifiant', async () => {
      const outdated = await scalar<number>(
        `SELECT count(*)::int FROM information_schema.columns
         WHERE table_schema = 'public'
           AND column_name = 'id'
           AND udt_name = 'uuid'
           AND table_name <> 'migrations'
           AND column_default NOT LIKE '%uuidv7%'`,
      );
      expect(outdated).toBe(0);

      await inRolledBackTransaction(async (runner) => {
        const statements = [
          `INSERT INTO sites (code, nom) VALUES ('UUID7', 'Contrôle') RETURNING id`,
          `INSERT INTO centres_couts (code, libelle) VALUES ('UUID7', 'Contrôle') RETURNING id`,
          `INSERT INTO fournisseurs (code, raison_sociale) VALUES ('UUID7', 'Contrôle') RETURNING id`,
          `INSERT INTO famille_biens (code, libelle, nature) VALUES ('UUID7', 'Contrôle', 'AUTRE') RETURNING id`,
          `INSERT INTO services (code, nom) VALUES ('UUID7', 'Contrôle') RETURNING id`,
          `INSERT INTO roles (code, libelle) VALUES ('UUID7_ROLE', 'Contrôle') RETURNING id`,
          `INSERT INTO permissions (code, libelle, module) VALUES ('uuid:read', 'Contrôle', 'uuid') RETURNING id`,
          `INSERT INTO parametres (cle, valeur, type) VALUES ('uuid_v7_test', '"ok"', 'STRING') RETURNING id`,
          `INSERT INTO sequences_codes (cle) VALUES ('UUID7') RETURNING id`,
        ];
        expect(statements.length).toBeGreaterThanOrEqual(8);
        for (const statement of statements) {
          const [row] = (await runner.query(statement)) as { id: string }[];
          expect(row.id.charAt(14)).toBe('7');
        }
      });
    });
  });

  describe('revert', () => {
    it('rétablit les localisations et les campagnes', async () => {
      await dataSource.undoLastMigration({ transaction: 'each' });
      expect(await tableNames()).toContain('localisations');
      expect(await tableNames()).toContain('campagnes_inventaire');
      expect(await tableNames()).not.toContain('inventaires');
      expect(await columnNames('zones')).toContain('localisation_id');
      expect(await columnNames('zones')).not.toContain('site_id');
      expect(await columnNames('campagnes_inventaire_lignes')).toContain(
        'ecart_applique_le',
      );
    });

    it('annule le suivi des écarts d’inventaire', async () => {
      await dataSource.undoLastMigration({ transaction: 'each' });
      expect(await columnNames('campagnes_inventaire_lignes')).not.toContain(
        'ecart_applique_le',
      );
      expect(await columnNames('campagnes_inventaire_lignes')).not.toContain(
        'ecart_valide_par',
      );
      expect(
        await indexDefinition(
          'idx_campagnes_inventaire_lignes_ecart_applique_par',
        ),
      ).toBeUndefined();
    });

    it('annule le numéro de série, la matrice, le préfixe, puis rétablit gen_random_uuid()', async () => {
      await dataSource.undoLastMigration({ transaction: 'each' });
      expect(
        await indexDefinition('uq_biens_immos_marque_numero_serie'),
      ).toBeUndefined();
      await dataSource.undoLastMigration({ transaction: 'each' });
      await dataSource.undoLastMigration({ transaction: 'each' });
      expect(await indexDefinition('uq_categorie_biens_prefixe_code')).toBe(
        undefined,
      );
      await dataSource.undoLastMigration({ transaction: 'each' });
      const uuidv7Left = await scalar<number>(
        `SELECT count(*)::int FROM information_schema.columns
         WHERE table_schema = 'public'
           AND column_name = 'id'
           AND udt_name = 'uuid'
           AND column_default LIKE '%uuidv7%'`,
      );
      const randomLeft = await scalar<number>(
        `SELECT count(*)::int FROM information_schema.columns
         WHERE table_schema = 'public'
           AND column_name = 'id'
           AND udt_name = 'uuid'
           AND column_default LIKE '%gen_random_uuid%'`,
      );
      expect(uuidv7Left).toBe(0);
      expect(randomLeft).toBeGreaterThanOrEqual(8);
    });

    it('annule l’alignement des colonnes de sécurité', async () => {
      await dataSource.undoLastMigration({ transaction: 'each' });
      expect(await columnNames('users')).toContain('tentatives_echouees');
      expect(await columnNames('jetons_reinitialisation')).toEqual(
        expect.arrayContaining(['jeton_hash', 'expire_le']),
      );
      expect(
        await indexDefinition('uq_jetons_reinitialisation_jeton_hash'),
      ).toBeDefined();
    });

    it('supprime toutes les tables et objets créés', async () => {
      await dataSource.undoLastMigration({ transaction: 'each' });
      expect(await tableCount()).toBe(0);
      expect(
        await scalar<number>(
          `SELECT count(*)::int FROM pg_extension WHERE extname = 'pg_trgm'`,
        ),
      ).toBe(0);
      expect(
        await scalar<number>(
          `SELECT count(*)::int FROM pg_proc WHERE proname = 'journal_audit_biens_append_only'`,
        ),
      ).toBe(0);
      expect(await scalar<number>('SELECT count(*)::int FROM migrations')).toBe(
        0,
      );
    });
  });

  describe('second run', () => {
    beforeAll(async () => {
      const executed = await dataSource.runMigrations({ transaction: 'each' });
      expect(executed).toHaveLength(8);
    });

    it('recrée le schéma à l’identique', async () => {
      expect(await tableNames()).toEqual(EXPECTED_TABLES);
      expect(
        await indexDefinition('uq_codes_barres_bien_id_actif'),
      ).toBeDefined();
      expect(await dataSource.showMigrations()).toBe(false);
    });
  });
});
