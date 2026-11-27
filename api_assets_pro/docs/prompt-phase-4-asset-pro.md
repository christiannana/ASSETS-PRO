# ASSET PRO — Phase 4 : Biens, codes-barres, documents et audit

Tu as livré les Phases 1 à 3. Ce message demande **uniquement la Phase 4** (section 11 de la spécification) : biens, codes générés, codes-barres, documents, audit automatique, recherche par scan, statistiques. Ne développe ni les transferts, ni les campagnes d'inventaire, ni l'amortissement, ni l'import/export (Phases 5 à 8). **Pas de Swagger.**

## Étape 0 — Mises à jour préalables (dans cet ordre)

1. **Spécification** : je joins la version à jour de `prompt-asset-pro-api.md` (précisions aux sections 4.4, 6.2, 7.1 et 7.2). Remplace la copie du dépôt, relis ces passages, et consigne dans `docs/ASSUMPTIONS.md` tout écart avec ce qui est déjà livré.
2. **Évolution de la matrice des rôles** : le seed ne donne pas aux rôles **déjà créés** les permissions ajoutées après coup (H2-24, H3-13) : une base existante n'a donc pas les lectures de référentiels d'`AGENT_INVENTAIRE`. Corrige cela proprement : à partir de maintenant, toute évolution de la matrice des **rôles système** se fait par une **migration de données** (ajouts seulement, `ON CONFLICT DO NOTHING`, jamais de retrait). Écris la migration `SyncSystemRolesMatrix` qui applique la matrice de référence actuelle de `docs/ROLES_PERMISSIONS.md` aux rôles existants. Le seed reste pour les installations neuves. Documente cette règle dans le `README.md`.
3. **Visibilité d'un site créé par un non-administrateur** (H3-06) : un gestionnaire limité à certains sites qui crée un site reçoit un 201 puis un 404 en le relisant. Corrige : à la création d'un site par un non-administrateur, ajoute automatiquement le site au périmètre de son créateur (`users_sites`), dans la même transaction. Teste-le.
4. **Scénarios de vérification** : le scénario HTTP de la Phase 3 a laissé un site `SCN01` et deux comptes de test dans la base de développement. Supprime-les maintenant (suppression logique ou physique selon ce qui est possible) et fais que tes scénarios nettoient ce qu'ils créent.

## Objectif

Le cœur métier : créer, retrouver, suivre et tracer les biens, avec leurs codes-barres et leurs pièces jointes, sans qu'aucune modification ne passe hors du journal d'audit.

## 1. Biens (`/biens`, module `assets`)

### Routes (section 6.2)
Déclare les routes statiques **avant** `/:id` pour éviter les conflits de paramètres.
- `GET /biens/statistiques`, `GET /biens/scan/:valeurCodeBarre`
- `GET /biens`, `POST /biens`, `GET /biens/:id`, `PATCH /biens/:id`, `DELETE /biens/:id`, `POST /biens/:id/restore`
- `POST /biens/:id/sortie`, `POST /biens/:id/annuler-sortie`
- `GET /biens/:id/historique`
- `GET /biens/:id/documents`, `POST /biens/:id/documents`, `DELETE /biens/:id/documents/:documentId`
- `POST /biens/:id/code-barre` (voir section 2)

### Création
- Champs : ceux de la section 4.4. Obligatoires : `designation`, `categorieId`, `emplacementId`, `dateAcquisition`, `valeurAcquisition`. **`emplacementId` est obligatoire à la création** (décision : le site du bien, son code et sa visibilité en dépendent ; un stock est un emplacement de type `ENTREPOT`). Il reste nullable en base.
- `etat` par défaut `BON`, `statut` par défaut `EN_STOCK`. À la création seuls `EN_STOCK` et `EN_SERVICE` sont acceptés ; les statuts terminaux ne s'atteignent que par `/sortie`.
- `devise` : valeur du paramètre `devise_defaut` si absente ; 3 lettres majuscules.
- Amortissement : si absents, `modeAmortissement`, `dureeAmortissementMois` et `tauxAmortissement` sont copiés de la catégorie ; si la catégorie est non amortissable, le mode est forcé à `NON_AMORTISSABLE`. `coefficientDegressif` reste nul sauf s'il est fourni (la Phase 7 le déduira du paramètre).
- **`codeBien` généré** (section 7.1) : `{PREFIXE}-{CODE_SITE}-{ANNEE}-{SEQUENCE 5 chiffres}`, année = année de `dateAcquisition`. Incrémente `sequences_codes` par `INSERT … ON CONFLICT (cle) DO UPDATE SET derniere_valeur = derniere_valeur + 1 RETURNING`, **dans la même transaction que l'insertion du bien** : pas de doublon, pas de trou. Si la séquence dépasse 99999, l'affichage s'élargit (6 chiffres). Le code n'est jamais modifiable.
- Option `genererCodeBarre` (défaut **`true`**) : génère le code-barres `CODE128` à la création, dans la même transaction.
- Un bien est créé, son code-barres généré et son audit écrit **atomiquement** : tout ou rien.

### Règles de validation
- **Montants** (décision) : `valeurAcquisition`, `valeurResiduelle`, `valeurCession` sont acceptés et renvoyés comme **nombres JSON** à 2 décimales maximum, de 0 à 9 999 999 999 999,99 (au-delà, 422). Convertis-les immédiatement en `Decimal` (`decimal.js`) ; aucun calcul en flottant. Stockage en `numeric(18,2)` (chaîne côté entité, H1-32). `valeurResiduelle` ≤ `valeurAcquisition`.
- **Dates** : format `AAAA-MM-JJ` ; `dateMiseEnService` ≥ `dateAcquisition` ; `garantieFin` ≥ `dateAcquisition` ; `dateAcquisition` non future.
- **Numéro de série** : unique, insensible à la casse, par couple (`marque`, `numeroSerie`) parmi les biens non supprimés ; ajoute une migration (`uq_biens_immos_marque_numero_serie`, index unique partiel sur `lower(coalesce(marque,''))`, `lower(numero_serie)` où `deleted_at IS NULL` et `numero_serie IS NOT NULL`). Doublon → 409 `NUMERO_SERIE_DEJA_UTILISE` avec le `codeBien` en cause.
- **Rattachements** : catégorie, emplacement, service, centre de coûts, fournisseur doivent exister, non supprimés ; le responsable doit être un utilisateur actif ; l'emplacement doit être dans le périmètre de l'utilisateur (sinon 404).
- **Bien parent** (`bienParentId`) : pas de cycle (une requête récursive), le parent n'est pas dans un statut terminal ; un bien qui a des enfants ne peut pas être supprimé.
- **`attributsSpecifiques`** (nature de la famille de la catégorie) : clés en `camelCase` français. `IMMOBILIER` : `superficieM2` (nombre > 0), `titreFoncier`, `adresse` (textes). `VEHICULE` : `immatriculation` (texte), `kilometrage` (entier ≥ 0). Autres natures : objet libre de valeurs simples, 20 clés maximum. Toute clé inconnue pour `IMMOBILIER` ou `VEHICULE` → 422. Taille maximale : 10 Ko.

### Modification
- `PATCH /biens/:id` exige le champ **`version`** lu par le client (verrou optimiste) ; version périmée → 409 `CONFLIT_VERSION`. Il en va de même pour `/sortie` et `/annuler-sortie`.
- Non modifiables : `codeBien`, `id`, `version`. Un bien en statut terminal n'est plus modifiable (409 `BIEN_SORTI`).
- Si le bien a déjà des lignes dans `amortissements_biens`, la modification de `valeurAcquisition`, `valeurResiduelle`, `dateMiseEnService`, `modeAmortissement`, `dureeAmortissementMois`, `tauxAmortissement` ou `coefficientDegressif` est refusée (409 `AMORTISSEMENT_EXISTANT`).
- Changement de `statut` via PATCH : permis entre `EN_STOCK`, `EN_SERVICE` et `EN_MAINTENANCE` (décision : les trois s'enchaînent librement) ; vers un statut terminal → refusé (utiliser `/sortie`). Changer `emplacementId`, `serviceId` ou `responsableId` par PATCH est accepté pour une correction ; les déplacements réels passeront par les transferts (Phase 5).
- Un bien présent dans un transfert actif (`SOUMIS` ou `VALIDE`, tables déjà créées) ne peut pas être modifié sur `emplacementId`, `serviceId`, `responsableId` (409 `BIEN_DANS_TRANSFERT_ACTIF`).

### Sortie (section 6.2 et 7.3)
`POST /biens/:id/sortie` : `{ statut: CEDE | MIS_AU_REBUT | PERDU | VOLE, dateSortie, motifSortie, valeurCession?, version }`. `dateSortie` ≥ `dateAcquisition`, non future ; `valeurCession` seulement pour `CEDE`. Refusée si le bien est dans un transfert actif. Renseigne `date_sortie`, `motif_sortie`, `valeur_cession` et le statut. `POST /biens/:id/annuler-sortie` (permission spéciale `biens:annuler-sortie`, réservée à `ADMIN`, migration de matrice incluse) remet le bien en `EN_STOCK` et vide les champs de sortie ; les deux écrivent l'audit.

### Suppression et restauration
`DELETE` (suppression logique) refusée (409 `RESSOURCE_UTILISEE`, avec `details.dependances`) si le bien a des enfants, des lignes de transfert, des lignes d'inventaire ou des amortissements : on utilise alors la sortie. `POST /biens/:id/restore` : 409 si la catégorie ou l'emplacement est supprimé, ou si son `numero_serie` est repris entre-temps.

### Liste et recherche
- Filtres : `categorieId`, `familleId`, `nature`, `fournisseurId`, `siteId`, `localisationId`, `zoneId`, `emplacementId`, `serviceId`, `centreCoutId`, `statut` (plusieurs valeurs), `etat`, `dateAcquisitionDu` / `dateAcquisitionAu`, `valeurMin` / `valeurMax`, `avecCodeBarre`.
- `search` : `code_bien`, `designation` (trigramme, index existant), `numero_serie`, `marque`, `modele`, valeur du code-barres actif ; insensible à la casse, `%` et `_` échappés.
- Tri autorisé : `codeBien`, `designation`, `dateAcquisition`, `valeurAcquisition`, `statut`, `createdAt`.
- **Périmètre** : un non-administrateur ne voit que les biens dont l'emplacement appartient à un site de `users_sites` ; hors périmètre → 404 sur le détail, absent des listes.
- Réponse de liste **allégée** : `id`, `codeBien`, `designation`, catégorie `{id, libelle}`, famille `{id, libelle, nature}`, chemin de l'emplacement (site, localisation, zone, emplacement : `id`, `code`, `nom`), service, `statut`, `etat`, `valeurAcquisition`, `devise`, `codeBarreActif` (valeur et type, ou nul). Détail : tous les champs plus les libellés des rattachements. Nombre de requêtes **constant** quel que soit le nombre de lignes (pas de N+1) ; teste-le.

### Statistiques
`GET /biens/statistiques` (filtres optionnels `siteId`, `categorieId`) : `total`, `parStatut`, `parFamille`, `parSite` et `valeurs` **groupées par devise** : `{ devise, valeurAcquisition, vnc }`. VNC = dernière `valeur_nette_comptable` connue de chaque bien ; pour un bien sans ligne d'amortissement, `valeurAcquisition` ; renvoie aussi `biensSansCalculAmortissement`. Agrégations en base, filtrées par périmètre, biens supprimés exclus.

## 2. Codes-barres (module `barcodes`, section 6.3 et 7.2)

- `POST /biens/:id/code-barre` : `{ type?: CODE128 | QR, remplacer?: boolean }`. La **première** valeur est le `codeBien`. Avec `remplacer=true`, l'actif est désactivé (`actif=false`, `desactive_le`, `motif_desactivation`) et la nouvelle valeur est `{codeBien}-R{n}` (n = nombre de codes déjà émis + 1). Sans `remplacer`, un bien qui a déjà un code actif renvoie 409 `CODE_BARRE_DEJA_ACTIF`. Une valeur n'est **jamais** réattribuée.
- `EAN13` : non généré ; accepté seulement si `valeur` est fournie (13 chiffres, clé de contrôle valide) pour enregistrer une étiquette fabricant existante.
- `POST /codes-barres/generer-lot` : `{ bienIds?: string[], filtres?: (mêmes filtres que la liste), type? }`, **1000 biens au maximum** par appel ; ne traite que les biens sans code actif et dans le périmètre ; réponse `{ generes, ignores, erreurs[] }` ; une seule transaction.
- `GET /codes-barres/:id/image?format=png|svg` : image via `bwip-js` (`code128` ou `qrcode`), `Content-Type` correct, en-tête de cache privé ; contrôle de périmètre sur le bien.
- `GET /biens/scan/:valeurCodeBarre` (**performance**) : recherche exacte (sensible à la casse) sur `codes_barres.valeur` actif, puis, à défaut, sur `code_bien` (insensible à la casse). Réponse allégée (identité, emplacement avec chemin, service, `etat`, `statut`, code-barres). Au plus **2 requêtes**. Code inconnu → 404 `CODE_BARRE_INCONNU` ; code désactivé → 409 `CODE_BARRE_DESACTIVE` (avec le `codeBien` si le bien est dans le périmètre) ; bien supprimé → 404 ; hors périmètre → 404. Expose aussi une méthode de service `findByBarcodeValue(valeur, { ignoreScope })` : la Phase 6 (campagnes) en aura besoin pour reconnaître un bien d'un autre site.

## 3. Documents (module `documents`, section 6.4)

- **Upload** `multipart/form-data` (`fichier`, `typeDocument`, `description?`) via `POST /biens/:id/documents`. Types acceptés : pdf, jpg, png, docx, xlsx. Taille : paramètre `taille_max_upload_mo` lu à chaque requête (le plafond dur du middleware est 100 Mo, le maximum du paramètre). Au-delà → 413 en français.
- **Type réel** : contrôle par signature (« magic bytes »), pas par extension ni `Content-Type` client. Choisis une bibliothèque **compatible CommonJS** (les versions récentes de `file-type` sont ESM seulement : prends une version CJS ou un `import()` dynamique, et consigne le choix). Fichier incohérent → 415. docx/xlsx sont des archives zip : vérifie le type OOXML précis.
- **Hachage SHA-256** calculé en flux. **Doublons** : même empreinte déjà jointe à ce bien → 409 `DOCUMENT_DEJA_JOINT` ; même empreinte jointe à un autre bien → réutilise la ligne `documents` et crée seulement le lien (un seul fichier sur disque).
- **Stockage** derrière l'interface `StorageService` (implémentation disque : `STORAGE_DRIVER=local`, `STORAGE_DIR`, ajoutés à `.env.example`, à la validation Joi et au `docker-compose.yml` avec un volume nommé). Nom stocké = identifiant v7 + extension, **jamais** le nom fourni ; aucune traversée de chemin possible ; au démarrage, vérifie que le dossier existe et est inscriptible, sinon l'API refuse de démarrer. Écriture atomique (fichier temporaire puis renommage) ; si l'insertion en base échoue, le fichier est supprimé.
- `GET /documents/:id/download` : permission `documents:read` **et** accès à au moins un bien lié dans le périmètre (ou administrateur) ; réponse en flux avec `Content-Disposition` correct pour les noms accentués (RFC 5987) ; jamais d'URL publique.
- `DELETE /biens/:id/documents/:documentId` retire le lien ; s'il ne reste aucun lien, supprime logiquement le document (le fichier reste sur disque, documente-le dans `ASSUMPTIONS.md`). Les modules transferts et campagnes réutiliseront ce service : écris-le de façon générique (rattachement par table de jointure, pas par `bien_id`).

## 4. Audit automatique (module `audit`, section 6.9)

- Service unique `AuditService.record(manager, …)` appelé **dans la transaction** de chaque écriture sur un bien. Pas de scripts qui modifient `biens_immos` en contournant le service. Le contexte (utilisateur, IP, user-agent) vient d'un stockage de contexte de requête (`AsyncLocalStorage` ou `nestjs-cls`).
- Actions émises dans cette phase : `CREATION`, `MODIFICATION`, `CHANGEMENT_STATUT` (si `statut` est le seul champ modifié), `SUPPRESSION`, `RESTAURATION`, `SORTIE`, `AJOUT_DOCUMENT`, `RETRAIT_DOCUMENT`, `GENERATION_CODE_BARRE` (une entrée par bien en lot), et l'annulation de sortie (`MODIFICATION` avec `referenceExterne = 'ANNULATION_SORTIE'`). Les autres actions viendront avec leurs phases.
- `anciennes_valeurs`, `nouvelles_valeurs` et `champs_modifies` ne contiennent **que les champs modifiés**, avec les noms de l'API (`camelCase`), sans `id`, `createdAt`, `updatedAt`, `deletedAt`, `version`. Aucune donnée sensible.
- `GET /biens/:id/historique` (`biens:read`) : journal paginé, filtres `action`, `du`/`au` ; chaque ligne porte l'utilisateur `{id, nom, prenom}` ; les libellés des clés étrangères modifiées sont résolus à la lecture en **une requête par type**.
- `GET /audit/biens` (`audit:read`) : filtres `bienId`, `userId`, `action`, `du`, `au` ; filtré par périmètre ; lecture seule.
- **Atomicité** : un test prouve qu'un échec après l'écriture du bien n'écrit **aucune** ligne d'audit, et qu'un échec de l'audit annule la modification.

## 5. Permissions et rôles
Utilise les codes existants (`biens:*`, `codes-barres:*`, `documents:*`, `audit:read`). Tu ajoutes seulement `biens:annuler-sortie`. Vérifie la matrice : `GESTIONNAIRE_PATRIMOINE` gère biens, codes-barres et documents ; `RESPONSABLE_SERVICE` et `AUDITEUR` lisent ; `AGENT_INVENTAIRE` lit les biens, scanne et lit les documents ; `AUDITEUR` lit l'audit. Corrige par **migration de données** (étape 0.2), régénère `docs/ROLES_PERMISSIONS.md`.

## 6. Données de démonstration
Étends `npm run seed:demo` : environ 12 biens répartis dans les catégories, avec codes-barres, idempotent (clé naturelle : numéro de série `DEMO-0001`, etc. ; saute les existants).

## Tests
- **Unitaires** : génération du code (formats, dépassement de 99999), copie des défauts de la catégorie, validation des montants et des dates, validation des `attributsSpecifiques`, transitions de statut, valeurs de réémission du code-barres, clé de contrôle EAN13, détection de cycle des biens parents, calcul du diff d'audit, vérification du type réel des fichiers.
- **E2E** : CRUD complet par rôle (403/404 selon permissions et périmètre) ; **20 créations concurrentes** → 20 codes distincts et contigus ; numéro de série en doublon ; verrou optimiste ; sortie, annulation, suppression refusée ; génération, remplacement et lot de codes-barres (valeurs jamais réutilisées, image PNG et SVG valides) ; scan (inconnu, désactivé, hors périmètre, ≤ 2 requêtes) ; upload (type falsifié → 415, trop gros → 413, doublon, téléchargement, accès refusé hors périmètre, nom accentué) ; historique et audit (contenu du diff, rollback) ; statistiques ; nombre de requêtes constant sur la liste ; migrations `run → revert → run`.
- **Performance** : un script insère 20 000 biens par SQL et mesure la liste (page 1 triée), une recherche texte et le scan ; **rapporte** les durées et les plans (`EXPLAIN`) sans faire échouer la suite sur le temps ; nettoie ensuite.
- Aucun test ne vide `journal_audit_biens`.

## Vérifications obligatoires avant de répondre
Exécute réellement et rapporte :
1. Migrations `run → revert → run`, puis `migration:check` sans écart.
2. `npm run seed`, `npm run seed:demo` deux fois chacun : mêmes comptes.
3. Scénario HTTP réel sur le build compilé : création d'un bien (code et code-barres reçus), lecture de l'image du code-barres, scan de sa valeur, upload d'un PDF puis téléchargement, modification avec `version`, tentative avec une version périmée (409), sortie, historique complet, statistiques, accès d'un utilisateur limité à un autre site (404). Le scénario **nettoie** ses données.
4. Aucune réponse ni aucun log ne contient de chemin disque, de jeton ou de hash de mot de passe.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` : tout passe.
6. Docker : si disponible, `docker compose up -d --build` puis `/api/health` et un upload de test. S'il ne l'est pas, dis-le : ne déclare pas cette vérification faite.

## À ne pas faire
- Pas de transferts, campagnes, amortissements, import/export. Pas de Swagger, pas de `TODO`, pas de code factice.
- Ne modifie aucune migration déjà livrée. Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.

## Documentation
Complète `README.md` : routes des biens, codes-barres, documents, audit avec un exemple d'appel chacune (dont l'upload multipart en `curl`), variables `STORAGE_*`, règle sur les migrations de la matrice des rôles.

## Format de ta réponse finale
1. Résultat de l'étape 0 (spécification, migration de matrice, site créé, nettoyage).
2. Liste des fichiers clés et leur rôle.
3. Commandes (migrations, seeds, lancement, tests).
4. Résultat des vérifications ci-dessus.
5. Hypothèses et écarts avec la spécification.
6. Phrase finale : « Phase 4 terminée, prêt pour la Phase 5 ».
