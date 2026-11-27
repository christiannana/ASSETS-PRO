# ASSET PRO — Phase 3 : Référentiels et paramètres

Tu as livré les Phases 1 et 2. Ce message demande **uniquement la Phase 3** (section 11 de la spécification). Ne développe ni les biens, ni les codes-barres, ni les documents (Phase 4). **Pas de Swagger.**

## Étape 0 — Mises à jour préalables (à faire en premier, dans cet ordre)

### 0.1 Remplacer la copie de la spécification
Le fichier de spécification présent dans le dépôt (`prompt-asset-pro-api (1).md`) est une **ancienne version** : il ne contenait pas la section 4.1 à jour. Je joins à ce message la version **actuelle** `prompt-asset-pro-api.md`. Remplace l'ancienne copie par celle-ci (un seul fichier de spécification dans le dépôt), relis les sections 3.3, 4 et 6.1, et consigne dans `docs/ASSUMPTIONS.md` tout écart constaté avec ce que tu as déjà livré.

### 0.2 Identifiants en `uuidv7()` (décision d'architecture)
Toutes les clés primaires `uuid` doivent utiliser `DEFAULT uuidv7()` (fonction **native de PostgreSQL 18**, sans extension) au lieu de `gen_random_uuid()`.
1. **Version de PostgreSQL** : PostgreSQL ≥ 18 devient obligatoire (dev, test, production). Mets à jour `docker-compose.yml` (image `postgres:18-alpine` ou plus récente), le `README.md`, la validation de l'environnement si elle contrôle la version, et H1-01 dans `docs/ASSUMPTIONS.md`. **Attention** : sur les images PostgreSQL 18 et plus, le volume de données se monte sur `/var/lib/postgresql` et non sur `/var/lib/postgresql/data` ; adapte le `docker-compose.yml` en conséquence (vérifie la documentation de l'image officielle).
2. **Nouvelle migration** `UseUuidV7Defaults` (ne modifie pas les migrations existantes) :
   - échoue avec un message clair si `server_version_num < 180000` ;
   - remplace le défaut de **chaque** colonne `id` de type `uuid` (hors table `migrations`) par `uuidv7()` ; une boucle `DO $$ … $$` sur `information_schema.columns` est acceptable, à condition que `down()` rétablisse exactement `gen_random_uuid()` ;
   - ne réécrit **aucun** identifiant existant (seul le défaut change).
3. **Entités** : `BaseEntity`, `TrackedEntity` et toute entité avec son propre `id` utilisent `@PrimaryColumn('uuid', { default: () => 'uuidv7()' })` (et non `@PrimaryGeneratedColumn('uuid')`, qui génère du v4). Vérifie que TypeORM récupère bien l'`id` après insertion (`RETURNING`). Centralise l'expression dans une constante.
4. **Code applicatif** : cherche tout endroit qui génère un identifiant lui-même (`randomUUID`, `uuid.v4`, `uuidv4`…), notamment le `jti` du refresh token (Phase 2). Remplace-les par `v7()` du paquet `uuid`, ou laisse la base générer l'identifiant. Seeds et fixtures de test compris.
5. **Tests** : un test e2e crée une ligne dans chaque table disposant d'un `id` (ou un échantillon représentatif d'au moins 8 tables) et vérifie que le 13ᵉ caractère de l'UUID vaut `7` ; un test de la migration vérifie `run → revert → run` et le défaut obtenu.

### 0.3 Nettoyages hérités
- Warning `LegacyRouteConverter` sur `/api/v1/*` : corrige-le (syntaxe de joker nommée de path-to-regexp v8, ex. `/api/v1/{*splat}`) et vérifie qu'il ne s'affiche plus au démarrage.
- Mets à jour `docs/DATA_MODEL.md` et `README.md` (PostgreSQL 18, uuidv7).
- Retire la mention « mode hors ligne » de H1-28 dans `docs/ASSUMPTIONS.md` : le mobile est toujours connecté (le scan reste idempotent, pour une autre raison : les doubles envois).
- Aligne ta version locale de PostgreSQL et celle de Docker (toutes deux en 18).

## Objectif

Les référentiels complets, protégés par les permissions de la Phase 2, avec leurs règles d'intégrité, le filtrage par site, les endpoints de paramètres, et un jeu de données de démonstration.

## Ressources à développer (section 6.1)

Chaque ressource : `GET /` (liste paginée, recherche `search`, tri autorisé, filtres propres), `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` (suppression logique), `POST /:id/restore`. Routes en français, noms de classes en anglais (section 3.2).

| Ressource | Route | Particularités |
|---|---|---|
| Sites | `/sites` | `GET /sites/:id/arborescence` |
| Localisations | `/localisations` | parent : `siteId`, filtre par site |
| Zones | `/zones` | parent : `localisationId`, filtres par localisation et site |
| Emplacements | `/emplacements` | parent : `zoneId`, filtres par zone, localisation, site, type |
| Services | `/services` | hiérarchie `parentId` sans cycle, `responsableId`, `siteId`, `PUT /services/:id/centres-couts` |
| Centres de coûts | `/centres-couts` | — |
| Fournisseurs | `/fournisseurs` | — |
| Familles de biens | `/familles-biens` | champ `nature` (enum) |
| Catégories de biens | `/categories-biens` | famille, préfixe de code, paramètres d'amortissement par défaut |
| Paramètres | `/parametres` | `GET /` (liste), `GET /:cle`, `PUT /:cle` uniquement (ni création ni suppression) |

### Règles de validation des champs
- **Codes** : supprime les espaces, mets en **majuscules** à l'écriture ; l'unicité insensible à la casse est déjà garantie en base (erreur 409 lisible si doublon).
- `sites.code` : `^[A-Z0-9]{2,15}$` (il entre dans le code des biens, section 7.1 : pas de tiret).
- `categorie_biens.prefixe_code` : `^[A-Z0-9]{2,10}$`, **unique** parmi les catégories non supprimées (à ajouter par migration si l'unicité n'existe pas encore ; documente-le).
- Autres codes : `^[A-Z0-9][A-Z0-9_-]{0,29}$`.
- Catégorie : si `amortissable = false`, `mode_amortissement_defaut` vaut `NON_AMORTISSABLE` (la contrainte CHECK existe, renvoie une erreur 422 claire avant d'atteindre la base) ; sinon durée en mois > 0 et taux entre 0 et 100 (pourcentage, voir H1-25).
- Fournisseur : email valide s'il est renseigné, téléphone normalisé en retirant espaces et points.
- Site : latitude entre −90 et 90, longitude entre −180 et 180.

### Règles d'intégrité (section 7.5)
- **Suppression refusée** si l'élément est utilisé, avec une erreur **409** de code `RESSOURCE_UTILISEE` et le détail `{ table, nombre }` des éléments **non supprimés** qui le référencent (enfants et biens) :
  site → localisations, utilisateurs, services, biens (via emplacements) ; localisation → zones ; zone → emplacements ; emplacement → biens ; famille → catégories ; catégorie → biens ; service → sous-services, utilisateurs, biens ; centre de coûts → biens, services ; fournisseur → biens.
  Fournis un utilitaire commun (un seul endroit) pour calculer ces comptes, sans requête N+1.
- **Restauration** : refusée (409) si le parent est lui-même supprimé ; si le code est repris entre-temps, le 409 d'unicité s'applique.
- **Changement de parent** (`siteId`, `localisationId`, `zoneId`, `familleId`…) : refusé (409) si l'élément ou l'un de ses descendants contient des biens, pour ne pas déplacer des biens d'un site à un autre sans passer par un transfert. Autorisé sinon.
- **Services** : détection de cycle lors de la modification de `parentId` (requête récursive, une seule requête) ; le responsable doit être un utilisateur actif ; `PUT /services/:id/centres-couts` remplace l'ensemble des liens, avec au plus un centre `principal`.
- Désactiver un élément (`actif = false`) ne le supprime pas ; les listes acceptent un filtre `actif`.

### Filtrage par site (section 5)
Applique `SiteScopeService` à `sites`, `localisations`, `zones`, `emplacements` : un non-administrateur ne voit que les sites de `users_sites` et leurs descendants. Un élément hors périmètre renvoie **404** (et non 403), pour ne pas révéler son existence. Les services, centres de coûts, fournisseurs, familles et catégories sont des référentiels globaux, visibles par tout détenteur de la permission `read`. Documente ce choix dans `ASSUMPTIONS.md`.

### Arborescence
`GET /sites/:id/arborescence` retourne `site → localisations → zones → emplacements`, imbriqués, avec `id`, `code`, `nom`, `type` et le nombre d'enfants, en **au plus 3 requêtes**, sans les éléments supprimés, filtrée par le périmètre de l'utilisateur.

### Paramètres
- Seul `PUT /parametres/:cle` modifie une valeur ; une clé inconnue renvoie 404 ; un paramètre `modifiable = false` renvoie 409.
- Valide la valeur selon la clé : `devise_defaut` (3 lettres majuscules), `amortissement_prorata` (`MOIS` ou `JOUR`), `coefficients_degressifs` (objet `{ "3-4": nombre, "5-6": nombre, "7+": nombre }`, coefficients > 1 et ≤ 3), `taille_max_upload_mo` (entier de 1 à 100), `duree_verrouillage_connexion_min` (entier de 1 à 1440). Une valeur invalide renvoie 422 avec un message français.
- Le cache de `SettingsService` est invalidé à chaque modification. Les modules existants qui lisent un paramètre (verrouillage de connexion) doivent voir la nouvelle valeur sans redémarrage ; teste-le.
- « Chaque changement est journalisé » : écris une ligne de log structurée (utilisateur, clé, ancienne et nouvelle valeur) et renseigne `updated_by` / `updated_at`. `journal_audit_biens` ne sert pas ici (il est réservé aux biens).

### Permissions
Utilise les permissions déjà au catalogue (`sites:read`, `sites:create`, etc.). **N'en invente pas de nouvelles** : `PUT /services/:id/centres-couts` demande `services:update`. Vérifie que la matrice de `docs/ROLES_PERMISSIONS.md` donne : `GESTIONNAIRE_PATRIMOINE` la gestion complète des référentiels, les autres rôles la lecture seule, `parametres:update` réservé à `ADMIN`. Corrige le seed si ce n'est pas le cas, et régénère la matrice.

## Seed de démonstration (`npm run seed:demo`)
Commande **distincte** du seed de la Phase 2, idempotente (rejouable sans doublon), **refusée si `NODE_ENV=production`** sauf option explicite. Elle crée : 2 sites (ex. `DLA01` Douala, `YDE01` Yaoundé), 2 localisations par site, quelques zones et emplacements, 4 services (dont un sous-service), 2 centres de coûts, 2 fournisseurs, 4 familles (une par `nature` pertinente) et leurs catégories (ex. `INF` informatique, `MOB` mobilier, `VEH` véhicules, `IMM` bâtiments non amortissables).

## Tests
- **Unitaires** : normalisation et validation des codes, détection de cycle des services, utilitaire de comptage des dépendances, validation des paramètres par clé, règle de changement de parent.
- **E2E** (par rôle : `ADMIN`, `GESTIONNAIRE_PATRIMOINE`, `AUDITEUR`, `AGENT_INVENTAIRE`) : CRUD complet de chaque ressource ; 403 selon le rôle ; doublon de code insensible à la casse → 409 ; suppression d'un élément utilisé → 409 avec les comptes ; suppression puis recréation du même code ; restauration avec parent supprimé → 409 ; cycle de services → 409 ; filtrage par site (404 hors périmètre, listes filtrées) ; arborescence (contenu, filtrage, nombre de requêtes) ; paramètres (validation, 404, 409, invalidation du cache) ; `seed:demo` exécuté deux fois sans doublon ; identifiants en version 7.
- Aucun test ne vide `journal_audit_biens` (trigger de la Phase 1).

## Vérifications obligatoires avant de répondre
Exécute réellement et rapporte le résultat :
1. Migrations `run → revert → run`, puis `migration:check` sans écart ; requête SQL montrant qu'**aucune** colonne `id` n'a encore `gen_random_uuid()` comme défaut.
2. `npm run seed` puis `npm run seed:demo`, chacun **deux fois** : mêmes comptes.
3. Scénario HTTP réel sur le build compilé : connexion `ADMIN` ; création d'un site, d'une localisation, d'une zone, d'un emplacement ; lecture de l'arborescence ; tentative de suppression du site (409 avec comptes) ; connexion d'un `AUDITEUR` (lecture OK, création 403) ; utilisateur limité à un site (l'autre site renvoie 404) ; `PUT /parametres/devise_defaut` puis relecture.
4. Démarrage du serveur : plus de warning `LegacyRouteConverter`.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` : tout passe.
6. Docker : si Docker est disponible, `docker compose up -d --build` puis `/api/health`. S'il ne l'est pas, dis-le explicitement : ne déclare pas cette vérification faite.

## À ne pas faire
- Aucun module Biens, Codes-barres, Documents, Transferts… (Phases 4 et suivantes). Pas de Swagger, pas de `TODO`, pas de code factice.
- Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.
- Ne modifie aucune migration déjà livrée.

## Documentation
Complète `README.md` : liste des routes des référentiels avec un exemple d'appel par module, commandes `seed`, `seed:demo`, prérequis PostgreSQL 18.

## Format de ta réponse finale
1. Résultat de l'étape 0 (spécification remplacée, migration `UseUuidV7Defaults`, nettoyages).
2. Liste des fichiers clés et leur rôle.
3. Commandes (migrations, seeds, lancement, tests).
4. Résultat des vérifications ci-dessus.
5. Hypothèses et écarts avec la spécification.
6. Phrase finale : « Phase 3 terminée, prêt pour la Phase 4 ».
