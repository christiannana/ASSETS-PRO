# ASSET PRO — Phase 7 : Amortissements

Tu as livré les Phases 1 à 6. Ce message demande **uniquement la Phase 7** (sections 4.9, 6.7 et 7.4 de la spécification) : le calcul des dotations aux amortissements des biens, la simulation, le plan d'amortissement d'un bien, la consultation par exercice avec totaux, le verrouillage d'un exercice, avec audit. Ne développe ni l'import ni l'export Excel, y compris `GET /import-export/amortissements/exporter` (Phase 8). **Pas de Swagger.**

## Étape 0 — Contrôles préalables (dans cet ordre)

1. **Spécification** : un seul fichier fait foi, `prompt-asset-pro-api.md` (racine du dépôt). La copie `prompt-asset-pro-api (1).md` est obsolète : ne la supprime pas, mais signale-la encore dans ton rapport. Relis les sections 4.9, 6.7 et 7.4 et consigne dans `docs/ASSUMPTIONS.md` (`H7-xx`) tout écart avec ce qui est déjà livré.
2. **Existant à réutiliser, sans le dupliquer** :
   - l'entité `AssetDepreciation` (`amortissements_biens`, module `src/modules/depreciation/` encore vide), l'enum `AppliedDepreciationMethod`, l'index unique `uq_amortissements_biens_bien_id_exercice`, les `CHECK` sur les montants et la période ;
   - les paramètres `amortissement_prorata` (`MOIS` ou `JOUR`) et `coefficients_degressifs` (`{"3-4":1.25,"5-6":1.75,"7+":2.25}`) via `SettingsService` et `SETTING_KEYS` (lecture en cache, invalidée à la modification) ;
   - `src/common/assets/money.ts` et `decimal.js` pour toute arithmétique monétaire ;
   - l'action d'audit `AMORTISSEMENT` et `AuditService.record` + `auditDiff` ;
   - `resolveDepreciation` (`asset-rules.ts`) : ce qui est déjà garanti à la création d'un bien, et ce qui ne l'est pas (la durée peut rester `null` ; `taux_amortissement` et `coefficient_degressif` sont des colonnes du bien) ;
   - le verrou `assertNotLockedByDepreciation` de `AssetsService` (409 `AMORTISSEMENT_EXISTANT` quand des données d'amortissement sont modifiées alors qu'une ligne existe) : vérifie qu'il couvre bien tous les champs qui influencent le calcul et qu'il ignore les lignes supprimées.
3. **Matrice des rôles** : vérifie dans `docs/ROLES_PERMISSIONS.md` que les permissions `amortissements:read|calculer|verrouiller` sont celles attendues (voir section 8). Si une base existante doit recevoir un droit manquant, utilise une **nouvelle** migration de données (ajouts seulement, `ON CONFLICT DO NOTHING`, règle H4-02). Ne modifie aucune migration déjà livrée.
4. **Hygiène du dépôt** : `storage/` vide, aucun fichier de scénario laissé, base de développement sans donnée de scénario (dotations de test, biens de test). Les tests e2e et scénarios utilisent un `STORAGE_DIR` temporaire (mécanisme de la Phase 5) et la base de test `asset_pro_test`.

## Objectif

Calculer, par exercice civil, la dotation, le cumul et la valeur nette comptable de chaque bien amortissable, selon le mode linéaire ou dégressif et le prorata temporis, sans jamais utiliser de flottants. Permettre de simuler avant d'enregistrer, de consulter les dotations avec leurs totaux, et de **verrouiller** un exercice clos pour qu'il ne soit plus jamais recalculé.

## 1. Modèle et références

- La table et l'entité existent. N'ajoute une migration que si tu en as réellement besoin (index, colonne, droit manquant) : nouvelle migration, `run → revert → run`, `migration:check` sans écart, et consigne-la. Vérifie notamment l'unicité `(bien_id, exercice)` face aux lignes supprimées logiquement (`deleted_at`), et la présence d'index utiles aux filtres par `exercice`.
- **Exercice** = année civile (1er janvier au 31 décembre). `date_debut_periode` et `date_fin_periode` d'une ligne couvrent la part de l'exercice **réellement amortie** (par exemple la mise en service au 15 avril donne un début au 1er avril en convention `MOIS` ; la sortie le 30 juin donne une fin au 30 juin). Documente ces conventions.
- `base_amortissable` = `valeur_acquisition − valeur_residuelle`. `valeur_nette_comptable` = `valeur_acquisition − cumul_amortissements`. Elle ne descend **jamais** sous `valeur_residuelle`. Les montants sont `numeric(18,2)`, arrondis au centime (`ROUND_HALF_UP`) ; la **dernière** dotation du plan absorbe l'écart d'arrondi, de sorte que la somme des dotations égale exactement la base.
- Réponses : DTO explicites, montants en **chaînes décimales** (`"1234.50"`), aucune entité brute.

## 2. Routes (section 6.7)

Préfixe `/api/v1`. Routes statiques avant `/:id`. Les routes `/amortissements` et `GET /biens/:id/plan-amortissement` relèvent du module `depreciation`.

- `POST /amortissements/calculer` : `{ exercice, siteId?, categorieId?, bienIds?, simulation }`
- `GET /biens/:id/plan-amortissement`
- `GET /amortissements?exercice=…`
- `POST /amortissements/exercices/:exercice/verrouiller`

## 3. Règles métier (section 7.4)

### Moteur de calcul : fonctions pures, testées
Dans `src/common/depreciation/` (aucun accès base, aucune dépendance Nest), avec `decimal.js` :
- **Amortissable** : la catégorie l'est, `mode_amortissement ≠ NON_AMORTISSABLE`, le bien n'est pas supprimé. Les terrains sont non amortissables : vérifie ce qui l'impose aujourd'hui (catégorie `amortissable = false`) ; n'invente pas de règle sur la nature IMMOBILIER sans la consigner.
- **Durée** : `duree_amortissement_mois` fait foi. Si elle est absente, dérive-la du taux linéaire (`taux_amortissement`, soit `1200 / taux` mois) ; sinon le bien est **ignoré** avec le code `DONNEES_INCOMPLETES` (jamais d'erreur globale). Consigne.
- **Départ** : `date_mise_en_service`, à défaut `date_acquisition`. Aucun amortissement avant ce départ ; un exercice antérieur au départ n'a pas de ligne.
- **Linéaire** : dotation annuelle = base / durée en années ; **prorata temporis** pour la première et la dernière année selon `amortissement_prorata` : `MOIS` (nombre de mois, le mois de départ compté entier : consigne et teste la convention) ou `JOUR` (jours réels sur 365 ou 366 : consigne). La dernière année solde exactement la base.
- **Dégressif** : taux linéaire = 1 / durée en années ; taux dégressif = taux linéaire × coefficient. Coefficient : celui du bien s'il est renseigné, sinon celui du paramètre `coefficients_degressifs` selon la durée en années (`3-4`, `5-6`, `7+`) ; durée inférieure à 3 ans : pas de dégressif possible, applique le coefficient 1 et consigne. Dotation de l'exercice = valeur nette comptable de début × taux dégressif (prorata la première année), avec **bascule automatique en linéaire** (sur le reliquat, réparti sur les années restantes) dès que la dotation linéaire du reliquat devient supérieure. Documente la base d'application et le prorata de la dernière année.
- **Sortie** : aucune dotation après `date_sortie` ; la dernière dotation est calculée **au prorata** jusqu'à la date de sortie ; la VNC ne passe pas sous la valeur résiduelle.
- **Fin de vie** : une fois la base totalement amortie, plus de ligne.
- Un paramètre mal formé (JSON des coefficients, valeur de prorata inconnue) → 422 `PARAMETRE_INVALIDE` avec message français, jamais un 500.
- Le moteur produit le **plan complet** d'un bien (tous les exercices, du départ à la fin de vie ou à la sortie). Le calcul d'un exercice est la ligne correspondante du plan : le cumul d'un exercice ne dépend donc pas des lignes enregistrées des exercices précédents.

### Calcul — `POST /amortissements/calculer`
- Corps : `exercice` (entier, 1900 à 2999), `siteId?`, `categorieId?`, `bienIds?` (au plus 10 000, UUID uniques), `simulation` (booléen **obligatoire**, pas de valeur par défaut). `bienIds` combiné aux autres filtres les restreint.
- Périmètre : seuls les biens des sites de l'utilisateur sont calculés (un administrateur voit tout) ; un `bienIds` hors périmètre est ignoré sans révéler son existence (code `BIEN_INTROUVABLE`). Biens supprimés exclus.
- **Simulation** : renvoie exactement ce qui serait enregistré, **n'écrit rien** (ni ligne, ni audit). Teste-le (comptage des lignes avant et après).
- **Exécution** : en une seule transaction, après un **verrou consultatif** par exercice (`pg_advisory_xact_lock`, comme le verrou des comptes administrateurs), enregistre les lignes par `INSERT … ON CONFLICT (bien_id, exercice) DO UPDATE … WHERE NOT verrouille` ; renseigne `calcule_le`, `calcule_par`. **Un exercice verrouillé n'est jamais recalculé** : ses lignes restent intactes et sont comptées dans `verrouilles` ; si **toutes** les lignes concernées sont verrouillées, 409 `EXERCICE_VERROUILLE`. Une ligne non verrouillée devenue sans objet (bien sorti avant l'exercice, par exemple) est supprimée (`DELETE` réel, consigné et journalisé) : documente.
- **Audit** : une ligne `AMORTISSEMENT` par bien dont la ligne est créée ou modifiée (`referenceExterne` = l'exercice, anciennes et nouvelles valeurs limitées aux champs modifiés ; voir `auditDiff`), dans la même transaction. Aucun audit pour un recalcul identique. Un échec d'audit annule tout.
- **Traitement par lots** (par exemple 500 biens) : le nombre de requêtes ne dépend pas du nombre de biens d'un lot, la résolution des catégories, des paramètres et des lignes existantes se fait par requêtes groupées. Teste-le.
- Réponse : `exercice`, `simulation`, `calcules`, `inchanges`, `verrouilles`, `ignores` (liste de `{ bienId, codeBien, code }` : `NON_AMORTISSABLE`, `DONNEES_INCOMPLETES`, `AVANT_MISE_EN_SERVICE`, `TOTALEMENT_AMORTI`, `SORTI`, `BIEN_INTROUVABLE`), les totaux (`totalDotation`, `totalCumul`, `totalVnc`) et le détail des lignes (au plus 200, avec un indicateur `tronque`).

### Plan — `GET /biens/:id/plan-amortissement`
- Plan complet, calculé par le moteur, jusqu'à la fin de vie ou la sortie : par exercice `exercice`, période, `dotation`, `cumul`, `vnc`, `mode`, et un `statut` : `ENREGISTRE`, `VERROUILLE` ou `PREVISIONNEL` (selon la ligne enregistrée). Si une ligne enregistrée **diffère** du plan théorique (données du bien modifiées avant verrouillage, paramètre changé depuis), indique-le (`ecart: true`) sans corriger.
- Bien non amortissable → 422 `BIEN_NON_AMORTISSABLE` ; données incomplètes → 422 `DONNEES_INCOMPLETES`. Bien hors périmètre ou supprimé : 404. Permissions `amortissements:read` **et** `biens:read`.

### Consultation — `GET /amortissements`
- `exercice` **obligatoire** (sinon 400). Filtres : `siteId`, `categorieId`, `centreCoutId`, `bienId`, `verrouille`, `search` (code bien, désignation ; insensible à la casse, `%` et `_` échappés), pagination (`page`, `limit` 100 au plus), tri (`codeBien` par défaut, `dotation`, `cumulAmortissements`, `valeurNetteComptable`).
- Chaque ligne : bien `{ id, codeBien, designation }`, catégorie, centre de coûts, mode, période, `baseAmortissable`, `dotation`, `cumulAmortissements`, `valeurNetteComptable`, `verrouille`, `calculeLe`, `calculePar`.
- **Totaux** sur **tout** le jeu filtré, pas seulement la page : total général (dotation, cumul, VNC, nombre de biens), `parCategorie` et `parCentreCout` (avec un groupe « sans centre de coûts »). Agrégations SQL, **nombre de requêtes constant**.
- Filtrage par site comme pour les biens.

### Verrouillage — `POST /amortissements/exercices/:exercice/verrouiller`
- Verrouille toutes les lignes de l'exercice en **un seul** `UPDATE` (même verrou consultatif que le calcul : pas de verrouillage au milieu d'un calcul). Exercice sans aucune ligne → 422 `EXERCICE_VIDE` ; déjà entièrement verrouillé → idempotent (200, `verrouilles: 0`) ; documente.
- Il porte sur **tout l'exercice**. Un utilisateur limité à certains sites ne doit pas pouvoir verrouiller des lignes hors de son périmètre : décide et consigne la règle (recommandé : réservé aux utilisateurs sans restriction de site, sinon 403 `PERIMETRE_INSUFFISANT`).
- Pas de déverrouillage par l'API (consigne-le : il se fait en base, par un administrateur de la base).
- Journalise l'opération (log structuré : utilisateur, exercice, nombre de lignes) ; le journal d'audit des biens reste réservé aux calculs.
- Réponse : `exercice`, `verrouilles`.

### Interactions
- Une fois qu'une ligne existe pour un bien, les données d'amortissement du bien ne sont plus modifiables (existant, 409 `AMORTISSEMENT_EXISTANT`) : teste-le en non-régression.
- La sortie d'un bien (`/biens/:id/sortie`) reste possible : le calcul suivant tient compte de `date_sortie`. Une ligne verrouillée n'est jamais corrigée. Consigne le comportement après une **annulation de sortie**.
- Un changement du paramètre `amortissement_prorata` ou des coefficients n'affecte que les calculs futurs ; les lignes déjà enregistrées ne sont pas modifiées tant qu'on ne recalcule pas. Consigne ce risque.

## 4. Périmètre par site (section 5)

Même règle que les autres modules : un administrateur voit tout ; un utilisateur limité à des sites ne voit, ne calcule et ne consulte que les biens de ces sites. Le verrouillage d'un exercice suit la règle choisie plus haut.

## 5. Codes d'erreur (dans `details.code`)

`EXERCICE_VERROUILLE`, `EXERCICE_VIDE`, `PERIMETRE_INSUFFISANT`, `BIEN_NON_AMORTISSABLE`, `DONNEES_INCOMPLETES`, `PARAMETRE_INVALIDE`, `AMORTISSEMENT_EXISTANT` (existant), et les motifs d'`ignores` ci-dessus. Tous les messages sont en français. Un bien hors périmètre ou inexistant répond 404.

## 6. Historique et audit

Les actions `AMORTISSEMENT` apparaissent dans `GET /biens/:id/historique` et `GET /audit/biens` avec leur différentiel. Vérifie que l'historique les affiche correctement (la référence est un exercice, pas un identifiant de transfert ni de campagne).

## 7. Performances

Le moteur doit traiter **10 000 biens** sans charger toute la table en mémoire (lots) et sans requête par bien. Mesure-le avec un script sur le modèle de `scripts/assets-performance.ts` (base de test uniquement, jamais la base de développement), rapporte le temps et le nombre de requêtes, et nettoie.

## 8. Permissions et rôles

Aucune permission nouvelle : `amortissements:read|calculer|verrouiller`. Matrice attendue (à vérifier, étape 0.3) :

| Rôle | Droits sur les amortissements |
|---|---|
| `ADMIN` | tout |
| `GESTIONNAIRE_PATRIMOINE` | tout |
| `RESPONSABLE_SERVICE` | lire seulement |
| `AUDITEUR` | lire seulement |
| `AGENT_INVENTAIRE` | aucun (403) |

`POST /amortissements/calculer` exige `calculer`, **y compris en simulation**. Documente dans `README.md` qui peut faire quoi. Régénère `docs/ROLES_PERMISSIONS.md` si la matrice change (`npm run docs:roles`, jamais prettier sur ce fichier).

## Tests

- **Unitaires du moteur** (cas **chiffrés, recalculés à la main**) : linéaire sur 36 mois sans prorata ; prorata `MOIS` en début d'année, en cours d'année et à la dernière année (par exemple base 12 000, 36 mois, mise en service le 15 avril : 3 000 la première année, 4 000, 4 000, puis 1 000) ; prorata `JOUR` avec année bissextile ; durée non multiple de 12 ; valeur résiduelle non nulle ; dégressif avec chacune des trois tranches de coefficient, **bascule en linéaire**, coefficient propre au bien, durée inférieure à 3 ans ; sortie en cours d'exercice (dernière dotation au prorata, rien après) ; sortie avant la mise en service ; bien totalement amorti ; la somme des dotations égale exactement la base, la VNC ne passe jamais sous la valeur résiduelle, le cumul est croissant ; arrondi `ROUND_HALF_UP` et absorption de l'écart par la dernière dotation ; durée dérivée du taux ; données incomplètes ; paramètres mal formés. Aucun flottant (`Number`) dans le moteur.
- **E2E** (par rôle : `ADMIN`, `GESTIONNAIRE_PATRIMOINE`, `RESPONSABLE_SERVICE`, `AUDITEUR`, `AGENT_INVENTAIRE`) :
  - calcul d'un exercice (linéaire et dégressif) et vérification chiffrée des lignes enregistrées ;
  - **simulation** : mêmes résultats que l'exécution, **aucune ligne ni audit écrit** ;
  - recalcul d'un exercice non verrouillé : idempotent (pas de doublon, pas d'audit si rien ne change) ; **deux calculs concurrents du même exercice** → une seule ligne par bien, aucun deadlock ;
  - verrouillage : exercice verrouillé non recalculé (lignes intactes, `verrouilles` dans la réponse, 409 `EXERCICE_VERROUILLE` si tout est verrouillé), exercice vide (422), idempotence, règle de périmètre, **verrouillage et calcul concurrents** ;
  - **atomicité** : un échec d'audit simulé sur le dernier bien n'enregistre ni ligne ni audit ;
  - biens ignorés (non amortissable, données incomplètes, avant mise en service, totalement amorti, sorti) listés avec leur code sans faire échouer le reste ;
  - périmètre (utilisateur limité à un site : ses biens seulement, `bienIds` hors périmètre ignoré, plan d'un bien hors périmètre en 404) ;
  - `GET /amortissements` : `exercice` obligatoire, filtres, tri, pagination, **totaux exacts sur le jeu filtré** (et non sur la page), `parCategorie`, `parCentreCout`, nombre de requêtes constant ;
  - plan d'un bien : exercices, statuts `ENREGISTRE` / `VERROUILLE` / `PREVISIONNEL`, écart signalé, bien non amortissable (422) ;
  - droits par rôle (403 pour `AGENT_INVENTAIRE`, lecture seule pour le responsable de service et l'auditeur) ;
  - non-régression : modification d'un bien amorti (409 `AMORTISSEMENT_EXISTANT`), sortie d'un bien, historique avec l'action `AMORTISSEMENT` ;
  - identifiants des nouvelles lignes en UUID v7 ;
  - migrations `run → revert → run` si une migration a été ajoutée.
- Aucun test ne vide `journal_audit_biens` (trigger de la Phase 1). Adapte `resetSecurityData` : `amortissements_biens` référence les biens en `RESTRICT` et doit être vidée avant eux.

## Vérifications obligatoires avant de répondre

Exécute réellement et rapporte le résultat :
1. Migrations `run → revert → run`, puis `migration:check` sans écart (même si tu n'as ajouté aucune migration, dis-le). Précise sur quelle base chaque commande a tourné ; ne lance jamais `migration:revert` sur la base de développement.
2. `npm run seed`, `npm run seed:demo` : mêmes comptes qu'avant (pas de doublon), deux fois chacun.
3. Scénario HTTP réel sur le build compilé, avec **au moins trois comptes** (un gestionnaire qui calcule et verrouille, un auditeur ou un responsable de service en lecture, un utilisateur limité à un autre site) : création de biens amortissables (linéaire et dégressif, un non amortissable), simulation, calcul, nouveau calcul identique, plan d'un bien, liste avec totaux, tentative d'un utilisateur sans droit (403), utilisateur limité (404 ou biens exclus), verrouillage, nouveau calcul refusé (409), modification d'un bien amorti refusée (409), historique d'un bien (entrée `AMORTISSEMENT`). Le scénario **nettoie** ses données et son dossier de stockage.
4. Aucune réponse ni aucun log ne contient de chemin disque, de jeton ou de hash de mot de passe.
5. `npm run lint`, `npm run typecheck`, `npx prettier --check src test`, `npm test`, `npm run test:e2e` : tout passe.
6. Performance : le résultat de la mesure sur 10 000 biens (section 7).
7. Docker : si disponible, `docker compose up -d --build` puis `/api/health` et un calcul. S'il ne l'est pas, dis-le explicitement : ne déclare pas cette vérification faite.

## À ne pas faire

- Pas d'import ni d'export Excel (Phase 8), pas de Swagger, pas de `TODO`, pas de code factice.
- Aucun flottant dans les calculs monétaires : `decimal.js` et chaînes décimales.
- Ne modifie aucune migration déjà livrée. Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.
- Aucune écriture sur `biens_immos` ; l'amortissement n'écrit que dans `amortissements_biens` et le journal d'audit (via `AuditService.record`).
- Ne lance pas `prettier --write` sur `docs/` ni sur le `README.md` sans vérifier ensuite le diff ; ne lance jamais prettier sur `docs/ROLES_PERMISSIONS.md`.
- Ne lis, n'affiche et ne copie jamais le contenu des fichiers `.env` ; ne lance aucun script temporaire sans l'avoir relu.

## Documentation

Complète `README.md` (section « ### Amortissements ») : routes avec un exemple d'appel par action (simulation, calcul, plan, liste, verrouillage), les formules (linéaire, prorata, dégressif, bascule) avec un exemple chiffré, les statuts d'une ligne du plan, la matrice des droits et le périmètre par site. Complète `docs/ASSUMPTIONS.md` (identifiants `H7-xx`) : exercice civil, conventions de prorata (`MOIS`, `JOUR`), durée dérivée du taux, coefficient et base du dégressif, bascule, durée inférieure à 3 ans, arrondis, sortie et annulation de sortie, lignes devenues sans objet, verrouillage (règle de périmètre, pas de déverrouillage), simulation, concurrence, changement de paramètres, audit `AMORTISSEMENT`, performances, migration éventuelle.

## Format de ta réponse finale

1. Résultat de l'étape 0 (spécification, existant réutilisé, matrice, hygiène du dépôt).
2. Liste des fichiers clés et leur rôle.
3. Commandes (migrations, seeds, lancement, tests).
4. Résultat des vérifications ci-dessus (dont la mesure de performance).
5. Hypothèses et écarts avec la spécification.
6. Phrase finale : « Phase 7 terminée, prêt pour la Phase 8 ».
