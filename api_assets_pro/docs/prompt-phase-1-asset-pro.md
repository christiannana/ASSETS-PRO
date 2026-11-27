# ASSET PRO — Phase 1 : Fondations et base de données

Tu as reçu le document de spécifications complet « PROJET ASSET PRO ». Ce message demande **uniquement la Phase 1** (section 11 du document). Ne développe aucun module métier (auth, biens, transferts, etc.) : ce sera pour les phases suivantes.

## Objectif

Livrer un projet NestJS qui démarre, se connecte à PostgreSQL, crée **tout** le schéma de données par migration, et dispose de toute l'infrastructure transverse. À la fin, les phases suivantes ne doivent avoir qu'à ajouter de la logique métier.

## À réaliser

1. **Projet** : initialise NestJS (TypeScript `strict`, ESLint, Prettier, scripts npm). Crée l'arborescence de la section 3.1 avec un module vide par domaine (module + dossiers `entities/` et `dto/`), sans logique métier.
2. **Configuration** : `@nestjs/config` avec validation du schéma d'environnement, `.env.example` complet, aucun secret en dur.
3. **Docker** : `Dockerfile` multi-stage et `docker-compose.yml` (api + postgres avec volume persistant et healthcheck). `docker compose up` doit démarrer l'ensemble.
4. **Base de données** :
   - `DataSource` TypeORM (`synchronize: false`), `BaseEntity` selon la section 3.3.
   - Crée les **35 entités** ci-dessous, avec colonnes, types, relations, index et contraintes décrits en section 4. Respecte la règle de langue de la section 3.2 (classes en anglais, tables et colonnes en français).
   - Génère la **migration initiale**, puis complète-la à la main pour ce que TypeORM ne génère pas : index uniques partiels (`WHERE deleted_at IS NULL`), contraintes `CHECK` (montants ≥ 0, enums), index unique partiel du code-barres actif, extension `pg_trgm` et son index sur `biens_immos.designation`, clés étrangères circulaires (`users.service_id` ↔ `services.responsable_id`) ajoutées après création des tables en `DEFERRABLE INITIALLY DEFERRED`.
   - La migration doit être **réversible** (`down` complet).
5. **Transverse** : `ValidationPipe` global, filtre d'exceptions global au format de la section 8 (avec traduction des erreurs TypeORM : unicité → 409, clé étrangère → 409/422), identifiant de requête + logger structuré, utilitaire de pagination (`PaginationQueryDto` + réponse `{ data, meta }`), `helmet`, CORS configurable, `@nestjs/throttler`, préfixe `/api/v1` (**sans Swagger**, ne pas installer `@nestjs/swagger`), endpoint `/api/health` (vérifie la base).
6. **Documentation** : `docs/DATA_MODEL.md` (liste des tables, relations, **diagramme ER Mermaid complet**), `docs/ASSUMPTIONS.md`, `README.md` (installation, variables d'environnement, commandes de migration).
7. **Tests** : tests unitaires du filtre d'exceptions et de l'utilitaire de pagination ; test e2e du endpoint de santé ; test qui exécute la migration, la revient en arrière, puis la rejoue sur une base vide.

## Les 35 tables à créer

- **Sécurité** : `users`, `roles`, `permissions`, `refresh_tokens`, `jetons_reinitialisation`
- **Lieux** : `sites`, `localisations`, `zones`, `emplacements`
- **Organisation** : `services`, `centres_couts`, `fournisseurs`
- **Biens** : `famille_biens`, `categorie_biens`, `biens_immos`, `codes_barres`, `documents`
- **Transferts** : `transferts_biens`, `transferts_biens_lignes`
- **Inventaire** : `campagnes_inventaire`, `campagnes_perimetres`, `campagnes_agents`, `campagnes_inventaire_lignes`
- **Jointures** : `biens_documents`, `transferts_documents`, `campagnes_documents`, `users_roles`, `roles_permissions`, `users_sites`, `services_centres_couts`
- **Autres** : `amortissements_biens`, `journal_audit_biens`, `import_jobs`, `parametres`, `sequences_codes`

## Vérifications obligatoires avant de répondre

Exécute réellement ces commandes et rapporte leur résultat :
1. `docker compose up -d` puis appel de `/api/health`.
2. Migration : `run`, puis `revert`, puis `run` à nouveau, sans erreur.
3. Requête SQL comptant les tables du schéma : le résultat doit être **35** (hors table des migrations).
4. Vérification en SQL que les index uniques partiels, les contraintes `CHECK` et la clé étrangère circulaire existent.
5. `npm run lint`, `npm test`, `npm run test:e2e` : tout doit passer.

## À ne pas faire

- Aucun endpoint métier, aucune authentification, aucun seed (phases 2 et suivantes).
- Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.
- Pas de `TODO` ni de code factice.

## Format de ta réponse finale

1. Arborescence du projet.
2. Liste des fichiers clés et leur rôle.
3. Commandes pour lancer le projet et les migrations.
4. Résultat des vérifications ci-dessus.
5. Hypothèses prises et écarts éventuels avec la spécification.
6. Phrase finale : « Phase 1 terminée, prêt pour la Phase 2 ».
