# Comprendre l'API ASSET PRO

Ce guide explique le fonctionnement de l'API, du premier démarrage jusqu'à la sortie
d'un bien. Il ne remplace pas le [`README.md`](../README.md) (commandes et exemples
d'appel), ni [`DATA_MODEL.md`](DATA_MODEL.md) (tables et contraintes), ni
[`ROLES_PERMISSIONS.md`](ROLES_PERMISSIONS.md) (les 102 permissions), ni
[`ASSUMPTIONS.md`](ASSUMPTIONS.md) (les décisions prises quand la spécification était
muette). Il dit *pourquoi* les pièces sont là, *qui* agit, et *dans quel ordre* les lire.

L'API est le serveur unique de deux clients qui ne sont pas dans ce dépôt : l'application
web Angular et l'application mobile Flutter. Elle ne dessine aucun écran. Elle enregistre
le patrimoine, décide ce que chaque personne a le droit de faire, et refuse le reste.

---

## 1. L'idée en une page

Une organisation possède des biens (ordinateurs, véhicules, terrains, mobilier). Chaque
bien a un lieu, un service, parfois un détenteur, une valeur, et une vie :

1. On le crée (achat ou import).
2. On lui donne un code et un code-barres.
3. On le déplace ou on le réaffecte (transfert).
4. On vérifie qu'il est bien là où on le croit (campagne d'inventaire).
5. On calcule, chaque année, ce qu'il a perdu de valeur (amortissement).
6. On le sort du parc (cession, rebut, perte, vol).
7. Tout cela laisse une trace que l'on ne peut plus modifier (journal d'audit).

Tout le reste — utilisateurs, sites, catégories, paramètres — existe pour que ces sept
étapes soient possibles, contrôlées et limitées au bon périmètre.

```mermaid
flowchart LR
  subgraph avant [Avant le bien]
    Users[Comptes et rôles]
    Lieux[Site, localisation, zone, emplacement]
    Org[Service, centre de coûts, fournisseur]
    Ref[Famille et catégorie]
  end
  Bien[Bien]
  Mouv[Transfert et inventaire]
  Fin[Amortissement, export, audit, sortie]
  avant --> Bien --> Mouv --> Fin
```

---

## 2. Les acteurs

Cinq rôles sont créés par le seed. Un utilisateur peut en cumuler plusieurs : ses droits
sont l'union des permissions de ses rôles. Le détail case par case est dans
[`ROLES_PERMISSIONS.md`](ROLES_PERMISSIONS.md).

| Rôle | Ce qu'il fait dans la vie de l'application |
| --- | --- |
| `ADMIN` | Tout. Il crée les comptes, change les paramètres, annule une sortie. Le guard ne consulte même pas sa liste de permissions : il passe. On ne peut pas lui retirer des droits via l'API. |
| `GESTIONNAIRE_PATRIMOINE` | Le métier. Il tient les référentiels, crée les biens, exécute les transferts, lance les inventaires, calcule et verrouille les amortissements, importe. Il ne gère pas les comptes ni les paramètres. |
| `RESPONSABLE_SERVICE` | Il voit le patrimoine, demande un transfert, le soumet, le valide ou le rejette, joint des documents, exporte. Il n'exécute pas le transfert et ne modifie pas les biens. |
| `AGENT_INVENTAIRE` | Il scanne les codes-barres des campagnes auxquelles on l'a affecté, dans ses zones. Il lit les lieux et peut joindre une photo. |
| `AUDITEUR` | Lecture seule, y compris le journal d'audit, plus les exports Excel. Il ne modifie rien. |

Deux limites se cumulent. La permission dit *ce que* l'on a le droit de faire. Le
périmètre de sites dit *où*. Un gestionnaire affecté seulement au site de Douala ne voit
pas les biens de Yaoundé : la réponse est 404, pas une liste vide qui révélerait
l'existence du bien. Un administrateur n'a pas de filtre de site. Un utilisateur qui n'est
pas administrateur et qui n'a aucun site dans `users_sites` ne voit aucun lieu.

Le demandeur d'un transfert ne peut pas valider sa propre demande, même s'il a le droit
`transferts:valider`.

---

## 3. Deux langues dans le même projet

Le code TypeScript est en anglais. La base, les routes et les messages sont en français.
Ce n'est pas un mélange accidentel : les tables portent les noms de la spécification.

| On dit dans le métier | Table | Classe | Route |
| --- | --- | --- | --- |
| Bien | `biens_immos` | `Asset` | `/biens` |
| Emplacement | `emplacements` | `Place` | `/emplacements` |
| Service | `services` | `Department` | `/services` |
| Famille | `famille_biens` | `AssetFamily` | `/familles-biens` |
| Catégorie | `categorie_biens` | `AssetCategory` | `/categories-biens` |
| Transfert | `transferts_biens` | `Transfer` | `/transferts` |
| Campagne | `campagnes_inventaire` | `InventoryCampaign` | `/campagnes-inventaire` |
| Amortissement | `amortissements_biens` | `AssetDepreciation` | `/amortissements` |
| Journal | `journal_audit_biens` | `AssetAuditLog` | `/audit/biens` |

Les identifiants sont des UUID version 7 (ordonnés dans le temps), générés par PostgreSQL
18 (`uuidv7()`). Les montants ne passent jamais par des nombres à virgule flottante :
`decimal.js` calcule, PostgreSQL stocke des `numeric(18,2)`, les réponses d'amortissement
exposent des nombres JSON issus de ces décimales exactes.

Les dates métier (`date_acquisition`, `date_sortie`) sont des dates sans heure. Les
instants (`created_at`, `scanne_le`) sont en UTC.

---

## 4. Par où l'on commence

### 4.1 Démarrer la machine

Ordre réel, que ce soit à la main ou via Docker :

1. PostgreSQL 18 est joignable. L'extension `pg_trgm` doit pouvoir être créée.
2. Les variables d'environnement sont lues (`.env`, ou `DOTENV_PATH`). Joi refuse de
   lancer l'API si un secret JWT manque, fait moins de 32 caractères, ou si les deux
   secrets sont identiques.
3. Les migrations créent les 35 tables, les index partiels, les CHECK, les clés étrangères
   circulaires et le trigger qui interdit de modifier le journal d'audit.
4. Le seed crée les 102 permissions, les 5 rôles, le compte `ADMIN_EMAIL` et les
   paramètres (`devise_defaut` = XAF, prorata au mois, coefficients dégressifs, taille
   d'upload, durée de verrouillage). Il est idempotent : le rejouer ne remet pas le mot
   de passe administrateur à zéro.
5. `npm run seed:demo` ajoute un jeu d'exemple (refusé en production). Les biens de
   démonstration n'ont pas de ligne d'audit : le script n'est pas un utilisateur connecté.
6. Le processus Node écoute. `GET /api/health` répond 200 si la base répond.

Avec Docker, l'étape 3 et l'étape 4 sont le même service `migrate`. L'API ne démarre que
s'il a réussi. Le code de cet enchaînement est `src/database/run-migrate-and-seed.ts`.

Le premier administrateur doit changer son mot de passe à la première connexion
(`doitChangerMdp`). Tant que c'est vrai, seules trois routes répondent : `/auth/me`,
`/auth/change-password` et `/auth/logout`.

### 4.2 Démarrer le métier

On ne peut pas créer un bien dans le vide. L'ordre des données est imposé par les clés
étrangères :

1. Un **site**, puis une **localisation**, puis une **zone**, puis un **emplacement**.
   L'emplacement est obligatoire à la création d'un bien : c'est lui qui dit à quel site
   le bien appartient, donc qui a le droit de le voir.
2. Une **famille** (sa nature : informatique, véhicule, immobilier…), puis une
   **catégorie** (son préfixe de code, son mode d'amortissement, sa durée).
3. Éventuellement un **service**, un **centre de coûts**, un **fournisseur**, un
   **responsable** (un utilisateur).
4. Alors seulement le **bien**.

Supprimer un maillon qui a encore des enfants est refusé (409), avec le nombre d'éléments
liés. La suppression est logique : `deleted_at` est renseigné, la ligne reste, les unicités
ne portent que sur les lignes encore actives.

### 4.3 Démarrer une requête

`src/main.ts` construit l'application Nest, appelle `configureApp` (`src/app.setup.ts`),
puis écoute le port. Chaque appel HTTP traverse ensuite, dans cet ordre :

```mermaid
flowchart TD
  A[En-tête X-Request-Id] --> B[helmet]
  B --> C[Lecture du JSON, 1 Mo]
  C --> D[CORS : origine absente ou liste blanche]
  D --> E[Préfixe /api/v1, sauf /api/health]
  E --> F[Limite de débit]
  F --> G[Jeton d'accès, sauf routes publiques]
  G --> H[Permissions]
  H --> I[Validation du corps, champs inconnus refusés]
  I --> J[Contrôleur puis service]
  J --> K[DTO, jamais l'entité brute]
  J --> L[Filtre d'erreurs si ça casse]
```

Les trois gardes sont globales (`src/app.module.ts`) : débit, puis authentification, puis
permissions. Une route oubliée n'est donc pas « ouverte » : elle exige un jeton. Le test
`route-protection.spec.ts` vérifie que seules la sonde et cinq routes `/auth` sont
publiques.

La limite est de 120 requêtes par minute, et de 10 sur `/auth/*` (sauf `/auth/me`). Elle
vit en mémoire : une seule instance. Plusieurs instances exigeraient un stockage partagé,
ce qui n'est pas fait.

Les erreurs ont toujours la même forme : `statusCode`, `error`, `message`, parfois
`details.code`, `path`, `timestamp`, `requestId`. Les messages sont en français. Une
unicité PostgreSQL devient un 409, une clé étrangère un 409 ou un 422. Le client ne voit
ni pile d'appel, ni chemin de disque, ni condensat de mot de passe.

---

## 5. La vie d'un bien, du début à la fin

C'est le fil qui relie tous les modules. Le bien `INF-DLA01-2026-00042` sert d'exemple :
préfixe de catégorie `INF`, site `DLA01`, année d'acquisition 2026, 42e numéro de cette
série.

### 5.1 Naissance

`POST /biens`. Dans **une** transaction :

- la catégorie et l'emplacement sont vérifiés, y compris le périmètre de sites ;
- le code est réservé dans `sequences_codes` (clé du genre
  `BIEN-2026-INF-DLA01`), par un `INSERT … ON CONFLICT`, donc sans trou ni doublon si
  deux créations arrivent ensemble ;
- le bien est inséré, statut `EN_STOCK` par défaut, état `BON` si on ne dit rien ;
- un code-barres CODE128 égal au code du bien est créé ;
- une ligne d'audit `CREATION` est écrite.

Le code ne change plus jamais. L'amortissement est hérité de la catégorie (linéaire,
dégressif ou non amortissable). Une catégorie non amortissable force le mode
`NON_AMORTISSABLE`. Les terrains passent par là : leur catégorie n'est pas amortissable.

`version` vaut 1. Toute modification ultérieure doit renvoyer cette version. Si quelqu'un
d'autre a modifié le bien entre-temps, la réponse est 409 `CONFLIT_VERSION`.

### 5.2 Vie courante

- `PATCH /biens/:id` corrige la fiche. Certains champs d'amortissement se figent dès qu'une
  ligne d'amortissement existe (409 `AMORTISSEMENT_EXISTANT`).
- `POST /biens/:id/code-barre` avec `remplacer: true` désactive l'ancien code et en émet
  un nouveau, `…-R2`, puis `…-R3`. Une valeur désactivée n'est jamais réattribuée.
- Les documents (facture, photo, contrat) sont stockés sur le disque via `StorageService`.
  Le MIME est contrôlé sur la signature du fichier, pas seulement sur l'extension. Un
  SHA-256 détecte les doublons. Rien n'est servi par une URL publique :
  `GET /documents/:id/download` revérifie le droit et le site.
- `GET /biens/scan/:valeur` est la recherche du mobile : d'abord le code-barres actif,
  sinon le code du bien. La réponse est courte (identité, lieu, état, statut).
- `GET /biens/statistiques` agrège les totaux en base, pas dans Node.

Statuts du bien :

```mermaid
stateDiagram-v2
  [*] --> EN_STOCK
  EN_STOCK --> EN_SERVICE
  EN_SERVICE --> EN_MAINTENANCE
  EN_MAINTENANCE --> EN_SERVICE
  EN_STOCK --> CEDE
  EN_SERVICE --> CEDE
  EN_STOCK --> MIS_AU_REBUT
  EN_SERVICE --> MIS_AU_REBUT
  EN_STOCK --> PERDU
  EN_SERVICE --> PERDU
  EN_STOCK --> VOLE
  EN_SERVICE --> VOLE
```

`CEDE`, `MIS_AU_REBUT`, `PERDU` et `VOLE` sont terminaux : plus de transfert, plus de
modification, sauf l'annulation de sortie réservée à l'administrateur
(`biens:annuler-sortie`). La sortie (`POST /biens/:id/sortie`) pose `date_sortie`, le
motif et, s'il y a lieu, la valeur de cession. L'amortissement s'arrête à cette date lors
du prochain calcul. Une ligne déjà verrouillée n'est pas réécrite.

La suppression d'un bien est logique. Le restaurer le ramène, sans recycler son code.

### 5.3 Déplacement

Un transfert ne déplace rien tant qu'il n'est pas exécuté. Voir la section 8.1.

### 5.4 Inventaire

Une campagne photographie le parc à un instant, puis compare les scans. Voir la section 8.2.
Appliquer un écart peut changer l'emplacement ou l'état du bien, avec une ligne d'audit
`INVENTAIRE`.

### 5.5 Valeur

Chaque année civile, un calcul produit une ligne dans `amortissements_biens` : dotation,
cumul, valeur nette. Verrouiller l'exercice fige ces lignes. Voir la section 8.3.

### 5.6 Fin

Le bien sorti reste en base, avec son historique, ses codes-barres désactivés ou non, ses
documents et son journal. Rien de tout cela n'est effacé par l'API. Le journal, lui, ne
peut même pas être modifié en SQL : un trigger lève `AP001` sur UPDATE, DELETE et TRUNCATE.

---

## 6. Les dépendances, dites simplement

### 6.1 Ce qui doit exister avant quoi

```mermaid
flowchart TD
  Param[parametres] --> Auth
  Roles[roles et permissions] --> Users
  Users --> Auth
  Sites --> Lieux[localisations, zones, emplacements]
  Familles --> Categories
  Lieux --> Biens
  Categories --> Biens
  Users --> Biens
  Biens --> Codes[codes-barres]
  Biens --> Docs[documents liés]
  Biens --> Transferts
  Biens --> Campagnes
  Biens --> Amort[amortissements]
  Biens --> Audit
  Transferts --> Export
  Campagnes --> Export
  Amort --> Export
  Biens --> Import
```

`parametres` est lu partout (devise, prorata, taille des fichiers, durée de verrouillage
de compte) à travers un cache invalidé à chaque modification. Seul l'administrateur peut
écrire une valeur (`parametres:update`). On ne crée pas et on ne supprime pas de paramètre
par l'API : les clés naissent dans le seed.

### 6.2 Ce que les modules Nest s'importent

Le graphe suit le métier, pas l'alphabet.

| Module | S'appuie sur |
| --- | --- |
| `auth` | utilisateurs, jetons, sites, paramètres, envoi d'e-mail |
| `users`, `roles` | `auth` |
| lieux (`sites` → `places`) | `auth` pour le périmètre |
| référentiels (services, fournisseurs, familles…) | leurs tables, et `auth` quand le périmètre compte |
| `audit` | le journal, `auth` |
| `barcodes` | `audit` |
| `documents` | le stockage, `auth` |
| `assets` | `auth`, paramètres, `audit`, `barcodes`, `documents` |
| `transfers` | `auth`, paramètres, `audit`, `documents` |
| `inventory-campaigns` | `auth`, paramètres, `audit`, `documents`, `barcodes` |
| `depreciation` | `auth`, paramètres, `audit` |
| `import-export` | `auth`, paramètres, `audit`, lectures des transferts et des campagnes |
| `settings` | la table `parametres`, exportée à presque tous |
| `health` | un ping PostgreSQL, hors authentification |

Les règles pures (pas de base, pas de Nest) vivent dans `src/common/` : amortissement,
transitions de transfert, statuts de ligne d'inventaire, codes, argent, différences
d'audit. Les services Nest les appellent. C'est là que sont les tests chiffrés.

### 6.3 Dépendances techniques

| Besoin | Choix |
| --- | --- |
| HTTP | NestJS 11, Express |
| Base | TypeORM 0.3, PostgreSQL ≥ 18, pilote `pg` |
| Mots de passe | argon2id |
| Jetons | `@nestjs/jwt`, secret d'accès et secret de rafraîchissement distincts |
| Argent | `decimal.js` |
| Excel en écriture | `exceljs` |
| Excel en lecture | lecteur maison (`saxes` + ZIP), parce que le lecteur flux d'`exceljs` ne fonctionne pas sous Node 24 |
| Images de codes-barres | `bwip-js` |
| Journaux | `pino` |
| E-mail | `nodemailer` si `MAIL_DRIVER=smtp`, sinon le texte part dans les journaux |
| Fichiers | disque local (`STORAGE_DIR`), derrière une interface prête pour un stockage compatible S3, non écrit |

Il n'y a pas de Swagger. La liste des routes est le README.

---

## 7. La sécurité, une fois pour toutes

### 7.1 Connexion

`POST /auth/login` reçoit l'e-mail et le mot de passe. Le mot de passe fait au moins
10 caractères, avec une majuscule, une minuscule, un chiffre et un symbole. Cinq échecs
verrouillent le compte pendant `duree_verrouillage_connexion_min` minutes (15 par défaut).

La réponse donne un jeton d'accès (15 minutes) et un jeton de rafraîchissement (7 jours).
Seul le **condensat** du refresh token est stocké. Chaque `POST /auth/refresh` en émet un
nouveau et invalide l'ancien. Représenter l'ancien ferme les sessions : c'est le signe
qu'un jeton a été volé et rejoué. `POST /auth/logout` révoque le refresh token présenté.

`POST /auth/forgot-password` répond la même chose que le compte existe ou non. Le jeton de
réinitialisation dure une heure, est à usage unique, et part par `MailService`. En
développement, l'e-mail est écrit dans les journaux. En production avec le pilote `log`,
le corps (qui contiendrait le lien) n'est pas journalisé.

Les champs `motDePasse`, `token`, `authorization` sont masqués dans les journaux
(`[MASQUÉ]`). Le condensat n'est pas sélectionné dans les lectures ordinaires de
l'utilisateur, et `@Exclude()` l'empêche d'être sérialisé si une entité était renvoyée par
erreur.

### 7.2 Permissions

Une permission s'écrit `ressource:action`, par exemple `biens:create`. Le décorateur
`@RequirePermissions(...)` exige **toutes** les permissions listées. Un export d'amortissements
demande donc à la fois `import-export:exporter` et `amortissements:read`.

`GET /auth/me` renvoie l'utilisateur, ses rôles, la liste triée de ses permissions et ses
sites. C'est la photo que le client Angular ou Flutter doit garder pour afficher ou cacher
les actions. L'API revérifie quand même à chaque appel.

### 7.3 Périmètre

`SiteScopeService` traduit « les sites de cet utilisateur » en fragment SQL. Les listes de
biens, de lieux, de transferts, de campagnes, d'amortissements et les exports l'utilisent.
Un identifiant hors périmètre répond 404. Un calcul d'amortissement ignore un bien hors
périmètre sans dire qu'il existe (`BIEN_INTROUVABLE` dans la liste des ignorés).

Le verrouillage d'un exercice est global. Un utilisateur limité à quelques sites ne peut
pas figer des lignes qu'il ne voit pas : 403 `PERIMETRE_INSUFFISANT`. Il n'existe pas de
déverrouillage par l'API.

---

## 8. Les quatre grands parcours

### 8.1 Transfert

But : déplacer, affecter ou faire rentrer des biens, avec une validation qui n'est pas
celle du demandeur.

| Type | Ce qu'il faut fournir | Effet à l'exécution |
| --- | --- | --- |
| `TRANSFERT` | un emplacement de destination | lieu, et service ou responsable s'ils sont fournis |
| `AFFECTATION` | un responsable de destination | le détenteur, et le lieu ou le service s'ils sont fournis |
| `RETOUR` | un emplacement de type entrepôt, sans responsable | le bien rentre au dépôt, son responsable est vidé |

Circuit :

```mermaid
stateDiagram-v2
  [*] --> BROUILLON
  BROUILLON --> SOUMIS
  SOUMIS --> VALIDE
  SOUMIS --> REJETE
  BROUILLON --> ANNULE
  SOUMIS --> ANNULE
  VALIDE --> ANNULE
  VALIDE --> EXECUTE
```

La référence `TRF-2026-00017` est prise dans la transaction de création. Tant que le
transfert n'est pas `EXECUTE`, les biens ne bougent pas. À la soumission, ils sont
réservés : un bien ne peut pas être dans deux transferts `SOUMIS` ou `VALIDE` à la fois.

`POST …/executer` est la seule étape qui écrit sur les biens. Elle est atomique : si un
bien a été modifié depuis la demande, ou s'il est sorti, **rien** n'est appliqué
(409). Une ligne d'audit `TRANSFERT` est écrite par bien. Seuls l'administrateur et le
gestionnaire ont `transferts:executer`.

Une campagne `EN_COURS` sur le même périmètre produit un avertissement dans les journaux,
sans bloquer le transfert. Le scan d'inventaire compare ensuite le lieu constaté à
l'emplacement **actuel** du bien, donc un transfert déjà exécuté ne fabrique pas un faux
écart « déplacé ».

### 8.2 Campagne d'inventaire

But : savoir, sur un périmètre, ce qui est trouvé, déplacé, dans un autre état, absent
ou en trop.

1. `POST /campagnes-inventaire` crée une campagne `PLANIFIEE`, code `INV-2026-001`.
   On y pose des périmètres (un site, ou une localisation, ou une zone) et des agents
   (`AGENT` ou `SUPERVISEUR`, éventuellement limités à une zone).
2. `POST …/demarrer` passe en `EN_COURS` et crée, en une requête, une ligne `A_VERIFIER`
   pour chaque bien non supprimé du périmètre qui est en stock, en service ou en
   maintenance.
3. `POST …/scans` (ou `/scans/lot`, 200 au plus) enregistre ce que l'agent voit :
   code-barres, lieu constaté, état, photo. Le statut est calculé tout de suite.

| Statut de ligne | Signification | Si on applique l'écart |
| --- | --- | --- |
| `A_VERIFIER` | pas encore scanné | rien |
| `TROUVE` | bon lieu, bon état | rien |
| `ETAT_DIFFERENT` | bon lieu, autre état | l'état du bien est mis à jour |
| `DEPLACE` | autre lieu | le lieu (et l'état s'il diffère) est mis à jour |
| `NON_TROUVE` | jamais scanné, clôture forcée | le bien ne change pas |
| `SURPLUS` | code inconnu, ou hors du champ de l'agent | rien : c'est un constat, sans `bien_id` |

4. On valide les écarts (`…/ecarts/:ligneId/valider`), puis on les applique
   (`…/ecarts/appliquer`). L'application est une transaction : audit `INVENTAIRE` par bien
   réellement modifié. Un bien sorti ou transféré depuis la validation est ignoré, les
   autres passent.
5. `POST …/cloturer` refuse s'il reste des lignes `A_VERIFIER`, sauf `forcer: true` avec
   la permission `forcer-cloture` : ces lignes deviennent `NON_TROUVE`.

Un agent n'est pas un gestionnaire. Il scanne dans ses zones (403 `ZONE_NON_AFFECTEE`
sinon). Un superviseur, un agent sans zone, ou un titulaire de
`campagnes-inventaire:update` n'est pas limité à une zone.

`GET …/avancement` calcule le taux de couverture en SQL (global, par zone, par agent).
`GET …/rapport` produit le classeur Synthèse / Lignes / Écarts.

### 8.3 Amortissement

But : pour une année civile, la dotation, le cumul et la valeur nette de chaque bien
amortissable, sans jamais utiliser de flottant.

Le moteur est `src/common/depreciation/`. Il ne connaît pas Nest. Il produit le plan
complet d'un bien ; le calcul d'un exercice est simplement la ligne de ce plan. Le cumul
ne dépend donc pas des lignes déjà enregistrées des années précédentes.

- Base = valeur d'acquisition − valeur résiduelle. La valeur nette ne descend jamais sous
  la valeur résiduelle. La somme des dotations égale exactement la base : la dernière
  dotation absorbe l'écart d'arrondi au centime.
- Départ = date de mise en service, sinon date d'acquisition.
- Linéaire : annuité = base / durée. Le prorata de la première et de la dernière année
  est au mois (le mois de départ compte en entier) ou au jour, selon
  `amortissement_prorata`.
- Dégressif : taux linéaire × coefficient (1,25 / 1,75 / 2,25 selon la durée, ou le
  coefficient propre du bien). On bascule en linéaire quand l'annuité linéaire du reliquat
  devient plus forte. Sous 3 ans, le plan reste linéaire.
- Après `date_sortie`, plus de dotation. La dernière est proratisée jusqu'à cette date.

`POST /amortissements/calculer` exige `simulation: true` ou `false`, y compris pour une
simulation (le droit `amortissements:calculer` est le même, les chiffres sont les mêmes).
La simulation n'écrit ni ligne ni audit.

L'exécution tient dans une transaction, sous un verrou consultatif propre à l'exercice,
par lots de 500 biens. Une ligne `verrouille` n'est jamais recalculée. Si tout est
verrouillé, 409 `EXERCICE_VERROUILLE`. Chaque bien créé, modifié ou supprimé reçoit une
ligne d'audit `AMORTISSEMENT`. Un échec d'audit annule tout le calcul.

`GET /biens/:id/plan-amortissement` mélange le réalisé et le prévisionnel. Une ligne
enregistrée qui ne correspond plus au calcul actuel est signalée (`ecart: true`) sans être
corrigée. `POST /amortissements/exercices/:exercice/verrouiller` fige l'année. Il n'y a
pas de route pour déverrouiller.

### 8.4 Import et export Excel

But : créer beaucoup de biens d'un coup, et ressortir des classeurs que le périmètre de
l'utilisateur a le droit de voir.

L'import lit la feuille `Biens` du modèle (`GET /import-export/biens/modele`). Les
références sont des **codes** (catégorie, site, localisation, zone, emplacement,
fournisseur), pas des UUID. Le code du bien n'est pas dans le fichier : il est généré
comme à l'unité.

- `SIMULATION` fait les mêmes contrôles et n'écrit pas les biens. Le job, lui, est
  conservé.
- `EXECUTION` est une transaction. Sans `partiel`, une ligne fausse annule tout. Avec
  `partiel=true`, les lignes valides sont créées.
- 10 000 lignes de données au plus. Au-delà de la taille `taille_max_upload_mo` (20 Mo
  par défaut), 413.
- L'archive ZIP est contrôlée avant lecture (nombre d'entrées, taille décompressée, pas
  de ZIP64, pas d'archive chiffrée).
- Chaque bien créé a son code-barres et une ligne d'audit `IMPORT` dont la référence est
  l'identifiant du job.

L'export écrit en flux (lots de 1 000). Au-delà de 100 000 lignes, 422
`EXPORT_TROP_VOLUMINEUX`. Quatre fichiers : les biens (mêmes filtres que la liste), les
amortissements d'un exercice, le bon d'un transfert, le rapport d'une campagne.

L'agent d'inventaire n'importe ni n'exporte. Le responsable et l'auditeur exportent
seulement. L'administrateur et le gestionnaire font les deux.

---

## 9. Les modules, un par un

Chaque module suit le même dessin : `*.module.ts` déclare le contrôleur et les services,
`entities/` est la table, `dto/` est le contrat HTTP. Le contrôleur ne décide presque
rien : il vérifie la forme, appelle le service, renvoie un DTO.

### 9.1 `health`

`GET /api/health`, hors préfixe `/api/v1`, sans jeton, sans limite de débit. Répond 200
si PostgreSQL répond, 503 sinon. Les journaux ne tracent pas ces appels. C'est la seule
porte d'entrée « la machine est-elle là ? ».

Fichiers : `src/modules/health/`.

### 9.2 `auth`

Identité et session. Login, rafraîchissement, logout, profil, changement de mot de passe,
mot de passe oublié et réinitialisation. Il possède aussi les gardes utilisées par toute
l'application (`JwtAuthGuard`, `PermissionsGuard`) et `AuthorizationService`, qui charge
rôles, permissions et sites avec un cache d'une minute, invalidé dès qu'un rôle ou un
site change.

Le périmètre (`SiteScopeService`) est ici parce que presque tous les modules en ont
besoin, et qu'`auth` est le module que les autres importent.

Fichiers : `src/modules/auth/`.

### 9.3 `users` et `roles`

Comptes, rôles, catalogue de permissions. Créer un utilisateur pose un mot de passe
initial et `doitChangerMdp`. Désactiver ou supprimer un compte ferme ses sessions.
`PUT /users/:id/roles` et `PUT /users/:id/sites` remplacent la liste, ils ne l'ajoutent
pas. Un non-administrateur ne peut pas créer ou rétrograder un administrateur, ni retirer
le dernier administrateur actif.

Les rôles système ne se suppriment pas. Le rôle `ADMIN` a toujours toutes les permissions :
`PUT /roles/:id/permissions` est refusé pour lui. Le catalogue se régénère dans
`docs/ROLES_PERMISSIONS.md` avec `npm run docs:roles`.

Fichiers : `src/modules/users/`, `src/modules/roles/`,
`src/database/seeds/permissions.catalog.ts`, `roles.matrix.ts`.

### 9.4 Les lieux : `sites`, `locations`, `zones`, `places`

Quatre niveaux, chacun avec le code unique dans son parent (insensible à la casse) :

`Site` → `Localisation` (bâtiment, étage) → `Zone` → `Emplacement` (bureau, salle,
entrepôt).

`GET /sites/:id/arborescence` renvoie l'arbre d'un coup. Les listes sont filtrées par les
sites de l'utilisateur. On ne supprime pas un niveau qui contient encore des enfants ou
des biens.

Fichiers : `src/modules/sites/`, `locations/`, `zones/`, `places/`.

### 9.5 L'organisation : `departments`, `cost-centers`, `suppliers`

- **Services** (`Department`) : un arbre. Changer `parentId` est refusé si cela crée un
  cycle. Un service peut être relié à plusieurs centres de coûts, un seul étant
  `principal`.
- **Centres de coûts** : le découpage analytique utilisé plus tard dans les totaux
  d'amortissement.
- **Fournisseurs** : l'origine d'achat du bien. L'e-mail et le téléphone sont validés,
  pas seulement stockés.

Le responsable d'un service est un utilisateur, et l'utilisateur a un service. Ces deux
clés étrangères sont circulaires et différées : on peut créer les deux dans la même
transaction.

Fichiers : `src/modules/departments/`, `cost-centers/`, `suppliers/`.

### 9.6 Le classement : `asset-families`, `asset-categories`

La famille porte la nature (`MATERIEL_INFORMATIQUE`, `VEHICULE`, `IMMOBILIER`,
`MOBILIER_EQUIPEMENT`, `AUTRE`). La catégorie porte le préfixe du code bien (unique,
2 à 10 caractères dans la pratique du seed, contrainte `^[A-Z0-9]{1,10}$`), le mode
d'amortissement, la durée et le taux par défaut.

Une catégorie utilisée par un bien, ou une famille utilisée par une catégorie, ne se
supprime pas.

Fichiers : `src/modules/asset-families/`, `asset-categories/`,
`src/common/referentials/category-rules.ts`.

### 9.7 `settings`

`GET /parametres`, `GET /parametres/:cle`, `PUT /parametres/:cle`. Cinq clés au départ :
`devise_defaut`, `amortissement_prorata`, `coefficients_degressifs`,
`taille_max_upload_mo`, `duree_verrouillage_connexion_min`. La valeur est du JSON typé
(`STRING`, `NUMBER`, `BOOLEAN`, `JSON`). Un coefficient mal formé ne fait pas planter le
calcul : l'amortissement répond 422 `PARAMETRE_INVALIDE`.

`SettingsService` met en cache. `SettingsWriteService` invalide le cache et journalise le
changement. Les modules métier importent le service, pas le contrôleur.

Fichiers : `src/modules/settings/`.

### 9.8 `assets`

Le cœur. Création, liste filtrée, fiche, modification, suppression logique, restauration,
sortie, annulation de sortie, historique, statistiques, scan, documents du bien,
émission du code-barres unitaire.

La liste accepte la recherche (insensible à la casse, `%` et `_` échappés), les filtres de
lieu, de catégorie, de statut, de dates, de valeurs, et la pagination `page`, `limit`
(100 au plus), `sort`. La réponse est `{ data, meta: { total, page, limit, totalPages } }`.
Les requêtes de liste sont écrites en SQL (`assets-sql.ts` est partagé avec l'export) pour
éviter le N+1.

`src/common/assets/` contient les règles pures : héritage de l'amortissement, cohérence
des dates et des montants, différence d'audit, détection de cycle si un bien est composant
d'un autre (`bien_parent_id`).

Fichiers : `src/modules/assets/`.

### 9.9 `barcodes`

Deux portes. `POST /biens/:id/code-barre` et `POST /codes-barres/generer-lot` (1 000 biens
sans code actif, au plus) créent. `GET /codes-barres/:id/image?format=png|svg` dessine,
avec `bwip-js`. Le type `EAN13` n'est pas généré : il sert à enregistrer une étiquette déjà
imprimée, 13 chiffres, clé de contrôle valide.

La planche d'étiquettes PDF n'existe pas : elle est hors périmètre.

Fichiers : `src/modules/barcodes/`. Le lot est exposé par `BarcodeBatchController` dans le
module `assets`, parce qu'il sélectionne des biens.

### 9.10 `documents`

Un fichier n'appartient pas directement à un bien. La table `documents` décrit le fichier
(nom, MIME, taille, SHA-256, type : facture, photo, contrat…). Des tables de liaison le
rattachent à un bien, à un transfert ou à une campagne. Ainsi la même mécanique sert aux
trois, et supprimer le lien ne mélange pas les règles de chaque domaine.

`GET /documents/:id/download` ne livre le flux que si un bien lié est dans le périmètre,
ou si un transfert lié est visible (alors il faut aussi `transferts:read`).

Le stockage est `src/common/storage/`. Le chemin configurable est `STORAGE_DIR`.

Fichiers : `src/modules/documents/`.

### 9.11 `transfers`

En-tête, lignes, circuit, pièces jointes. `TransfersService` écrit, `TransfersQueryService`
lit et est exporté pour que l'export Excel réutilise exactement la même visibilité.

`version` est obligatoire sur chaque action. Les règles de transition sont pures :
`src/common/transfers/transfer-rules.ts`.

Fichiers : `src/modules/transfers/`.

### 9.12 `inventory-campaigns`

Plusieurs services, parce que le sujet est large :

| Service | Rôle |
| --- | --- |
| `CampaignsService` | création, périmètres, agents, démarrage, clôture, annulation |
| `CampaignScansService` | un scan et un lot |
| `CampaignGapsService` | validation et application des écarts |
| `CampaignsQueryService` | listes, lignes, avancement, écarts |
| `CampaignAccessService` | qui voit la campagne, qui a le droit de scanner cette zone |

Les règles de statut de ligne sont pures : `src/common/campaigns/campaign-rules.ts`.

Le rapport Excel n'est pas dans ce module. Il est dans `import-export`, pour que le code
Excel reste au même endroit et qu'il n'y ait pas de cycle entre les deux modules.

Fichiers : `src/modules/inventory-campaigns/`.

### 9.13 `depreciation`

Quatre services : paramètres du calcul, calcul, verrouillage, lecture (liste et plan).
Deux contrôleurs : `/amortissements` et `GET /biens/:id/plan-amortissement` (ce dernier
exige `amortissements:read` et `biens:read`).

Le moteur ne écrit rien. Le service d'exécution écrit `amortissements_biens` et l'audit.
Changer le prorata ou les coefficients ne réécrit pas les lignes déjà enregistrées : seul
un nouveau calcul, sur un exercice non verrouillé, en tient compte.

Fichiers : `src/modules/depreciation/`, `src/common/depreciation/`.

### 9.14 `import-export`

| Pièce | Rôle |
| --- | --- |
| `BiensTemplateService` | le modèle, listes limitées aux sites de l'utilisateur |
| `BiensImportService` | simulation et exécution |
| `ImportJobsService` | la trace `import_jobs`, visible par son lanceur ou par un administrateur |
| `BiensExportService`, `AmortissementsExportService`, `TransfersExportService` | les trois exports |
| `CampaignReportService` | le rapport d'inventaire, route posée sur `/campagnes-inventaire/:id/rapport` |

Le lecteur de classeur est `src/modules/import-export/xlsx/`. Il refuse les archives
piégées avant d'interpréter le XML.

Fichiers : `src/modules/import-export/`.

### 9.15 `audit`

Deux usages, un seul journal.

- **Écriture.** `AuditService.record` (ou `recordMany` pour l'import) est appelé par les
  autres modules, dans la même transaction que la modification. L'action est l'une de :
  `CREATION`, `MODIFICATION`, `SUPPRESSION`, `RESTAURATION`, `TRANSFERT`,
  `CHANGEMENT_STATUT`, `SORTIE`, `AJOUT_DOCUMENT`, `RETRAIT_DOCUMENT`,
  `GENERATION_CODE_BARRE`, `INVENTAIRE`, `AMORTISSEMENT`, `IMPORT`. Le différentiel
  (`auditDiff`) ne garde que les champs qui ont changé. Les mots de passe n'y entrent
  jamais. `reference_externe` pointe vers le transfert, la campagne, l'exercice ou le job
  d'import.
- **Lecture.** `GET /audit/biens` pour l'auditeur et l'administrateur, filtré par le
  périmètre. `GET /biens/:id/historique` est la même histoire, vue depuis le bien, et elle
  vit dans le module `assets`.

Ce n'est pas un intercepteur magique sur toutes les tables. Chaque opération métier
appelle le service. L'avantage : on n'audite pas une mise à jour technique sans sens, et
l'échec de l'audit annule l'opération. Le filet physique est le trigger PostgreSQL.

Fichiers : `src/modules/audit/`, `src/common/assets/audit-diff.ts`.

---

## 10. Ce qui se passe au milieu, et que l'on oublie

- **Pagination.** `page` commence à 1, `limit` vaut 20 par défaut et 100 au plus. Le tri
  n'accepte que des colonnes prévues. Trier sur `motDePasseHash` est refusé.
- **Concurrence.** Les biens, transferts et campagnes ont `version`. Les codes et les
  exercices utilisent en plus un verrou PostgreSQL (`pg_advisory_xact_lock` ou
  `ON CONFLICT` sur `sequences_codes`). Deux imports de biens se suivent, ils ne se
  mélangent pas.
- **Transactions.** Création de bien, exécution de transfert, application d'écarts,
  clôture de campagne, calcul d'amortissement, import : une transaction. Si l'audit échoue,
  rien n'est gardé.
- **Identité de la requête.** `RequestActorInterceptor` retient qui appelle, pour remplir
  `created_by` et `updated_by`. L'adresse IP et le user-agent vont sur les sessions et,
  quand c'est pertinent, sur l'audit. Ils sont tronqués.
- **Soft delete.** `deleted_at` partout sauf sur les lignes techniques (jetons, lignes de
  transfert, lignes d'inventaire, séquences) et sur le journal, qui n'a pas le droit de
  disparaître.

---

## 11. Intégrer un client

Angular et Flutter parlent HTTP. Ils n'ont pas accès à la base.

1. `POST /api/v1/auth/login`. Conserver les deux jetons. Le corps de login s'appelle
   `motDePasse`, pas `password`.
2. Envoyer `Authorization: Bearer <accessToken>` sur tout le reste.
3. Quand l'accès expire (15 minutes, ou un 401 `JETON_INVALIDE`), appeler
   `POST /auth/refresh` avec le refresh token, remplacer les deux jetons, et rejouer
   l'appel. Ne jamais rejouer un refresh token déjà utilisé.
4. Lire `GET /auth/me` pour savoir quelles actions montrer. Masquer un bouton ne remplace
   pas le contrôle serveur : un 403 `PERMISSION_REFUSEE` ou un 404 restent normaux.
5. Si `doitChangerMdp` est vrai, n'appeler que le changement de mot de passe.
6. Afficher `message` des erreurs. Le code stable est `details.code`
   (`TRANSITION_INVALIDE`, `BIEN_DANS_TRANSFERT_ACTIF`, `EXERCICE_VERROUILLE`…).
7. Les listes se paginent. Les fichiers (image de code-barres, document, Excel) sont des
   flux, avec `Content-Disposition`. Les exports portent `Cache-Control: no-store`.
8. Le scan mobile appelle `GET /biens/scan/:valeur`, puis, pendant une campagne,
   `POST /campagnes-inventaire/:id/scans`.
9. L'origine du navigateur doit être dans `CORS_ORIGINS`. Un appel sans en-tête `Origin`
   (mobile, serveur, curl) n'est pas soumis au CORS. Cela ne le dispense pas du jeton.

Le préfixe de toutes les routes métier est `/api/v1`. La santé est `/api/health`.

---

## 12. Par où lire le code, et où chaque histoire se termine

Ordre de lecture utile, une fois le guide lu :

1. `src/main.ts` et `src/app.setup.ts` : ce qui enveloppe chaque requête.
2. `src/app.module.ts` : l'ordre des gardes et la liste des modules.
3. `src/modules/auth/guards/` : jeton, puis permissions.
4. `src/modules/auth/authorization/site-scope.service.ts` : le « où ».
5. `docs/DATA_MODEL.md` : les 35 tables, puis le diagramme.
6. `src/modules/assets/assets.service.ts` : la naissance d'un bien. Chercher la transaction
   de création, puis la sortie.
7. `src/common/transfers/transfer-rules.ts`, puis `transfers.service.ts`, méthode
   d'exécution.
8. `src/common/campaigns/campaign-rules.ts`, puis les services de scan et d'écarts.
9. `src/common/depreciation/depreciation-engine.ts`, puis
   `depreciation-calculation.service.ts`.
10. `src/modules/import-export/import/biens-import.service.ts`.
11. `src/modules/audit/audit.service.ts`.

Où ça se termine, selon la question :

| Question | Dernier endroit |
| --- | --- |
| La requête a-t-elle le droit d'entrer ? | `PermissionsGuard` |
| Le bien est-il visible ? | le SQL de périmètre, puis 404 |
| Le code du bien est-il posé ? | `sequences_codes`, dans la transaction de création |
| Le bien a-t-il bougé ? | `POST /transferts/:id/executer`, pas avant |
| Le constat a-t-il changé le bien ? | `POST …/ecarts/appliquer`, pas le scan |
| La valeur de l'année est-elle figée ? | `POST /amortissements/exercices/:exercice/verrouiller` |
| Qui a fait quoi ? | `journal_audit_biens`, en lecture via `/audit/biens` ou l'historique du bien |
| Le fichier Excel est-il fini ? | le flux HTTP, rien n'est gardé sur le disque pour un export ; l'import ne conserve pas le classeur, seulement le job |

---

## 13. Ce que l'API ne fait pas

Pas d'interface. Pas de documentation OpenAPI. Pas de planches d'étiquettes PDF. Pas de
mode hors ligne. Pas de multi-entreprises. Pas d'écriture dans un logiciel comptable
externe. Pas de notifications push. Pas de mise à jour des biens existants par Excel :
l'import crée. Pas de déverrouillage d'exercice. Pas de modification du journal d'audit.

Ces limites sont voulues. Les étendre, c'est un nouveau sujet, pas un oubli dans un
module.
