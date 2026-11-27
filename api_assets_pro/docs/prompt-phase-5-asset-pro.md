# ASSET PRO — Phase 5 : Transferts et affectations de biens

Tu as livré les Phases 1 à 4. Ce message demande **uniquement la Phase 5** (section 11 de la spécification) : le circuit complet des transferts, avec audit. Ne développe ni les campagnes d'inventaire, ni l'amortissement, ni l'import/export (Phases 6 à 8). L'export Excel du bon de transfert (`GET /import-export/transferts/:id/exporter`) viendra en Phase 8. **Pas de Swagger.**

## Étape 0 — Contrôles préalables (dans cet ordre)

1. **Spécification** : un seul fichier fait foi, `prompt-asset-pro-api.md` (racine du dépôt). La copie `prompt-asset-pro-api (1).md` est obsolète : ne la supprime pas, mais signale-la dans ton rapport. Relis les sections 4.5, 6.5, 7.1 et 7.3 et consigne dans `docs/ASSUMPTIONS.md` tout écart avec ce qui est déjà livré (entités `Transfer`, `TransferLine`, `TransferDocument`, contrainte `chk_transferts_biens_valideur`, enums).
2. **Service de documents à rendre réellement générique** : la Phase 4 demandait un rattachement « par table de jointure, pas par `bien_id` ». Or `DocumentsService.attachToAsset` et `detachFromAsset` sont liés à `biens_documents` et écrivent l'audit d'un bien. Refactore-les :
   - un cœur générique (valider le fichier, calculer le SHA-256, dédupliquer, stocker, créer le lien, retirer le lien, supprimer logiquement le document s'il ne reste aucun lien) paramétré par un descripteur de jointure (`biens_documents`, `transferts_documents`, `campagnes_documents` : table, colonne propriétaire) ;
   - l'audit d'un bien (`AJOUT_DOCUMENT` / `RETRAIT_DOCUMENT`) reste appelé par le module des biens, pas par le cœur ;
   - les tests de la Phase 4 sur les documents des biens doivent continuer à passer sans modification de comportement ;
   - **le téléchargement** `GET /documents/:id/download` doit aussi accepter un document lié uniquement à un transfert, si l'utilisateur voit ce transfert (voir « Périmètre » ci-dessous).
3. **Matrice des rôles** : vérifie dans `docs/ROLES_PERMISSIONS.md` que les permissions `transferts:*` sont celles attendues (voir section 7 de cette consigne). Si une base existante doit recevoir un droit manquant, utilise une **nouvelle** migration de données (ajouts seulement, `ON CONFLICT DO NOTHING`, règle H4-02). Ne modifie aucune migration déjà livrée.
4. **Hygiène du dépôt** : le dossier `api_assets_pro/storage/` contient un PDF issu du scénario de la Phase 4. Vérifie que `storage/` (et `dist/`) sont dans `.gitignore`, supprime les fichiers laissés par les scénarios, et fais que les scénarios et les tests e2e utilisent un `STORAGE_DIR` temporaire qu'ils suppriment à la fin. Vérifie aussi que la base de développement ne contient plus de données de scénario (sites, utilisateurs, biens, transferts de test).

## Objectif

Permettre de déplacer, d'affecter ou de retourner des biens par un circuit contrôlé (brouillon → soumission → validation → exécution), avec séparation des tâches, historique, pièces jointes et écriture dans le journal d'audit de chaque bien concerné, atomiquement.

## 1. Modèle et références

- Aucune table ni colonne à ajouter, en principe. Si tu en as besoin (index, par exemple), fais-le par une **nouvelle** migration et consigne-le.
- `reference` : `TRF-{ANNEE}-{SEQUENCE sur 5 chiffres}`, attribuée **à la création du brouillon**, par `INSERT … ON CONFLICT (cle) DO UPDATE … RETURNING` sur `sequences_codes` (clé `TRF-{ANNEE}`), **dans la même transaction** que l'insertion. `ANNEE` = année UTC de création. Réutilise le générateur de séquences de la Phase 4 (ne duplique pas le SQL).
- `version` (verrou optimiste) : `PATCH` **et chaque action** (`soumettre`, `valider`, `rejeter`, `annuler`, `executer`) exigent le champ `version` lu par le client ; version périmée → 409 `CONFLIT_VERSION`.
- Les montants n'interviennent pas ici ; aucune entité brute n'est exposée (DTO de réponse explicites).

## 2. Routes (section 6.5)

Routes statiques avant `/:id`. Routes en français, classes en anglais.

- `GET /transferts` (liste paginée), `POST /transferts`, `GET /transferts/:id`, `PATCH /transferts/:id`
- `POST /transferts/:id/soumettre`, `/valider`, `/rejeter`, `/annuler`, `/executer`
- `DELETE /transferts/:id` (suppression logique), `POST /transferts/:id/restore`
- `GET /transferts/:id/documents`, `POST /transferts/:id/documents` (multipart : `fichier`, `typeDocument`, `description?`), `DELETE /transferts/:id/documents/:documentId`

## 3. Règles métier

### Création (brouillon) — `POST /transferts`
Corps : `type`, `motif`, `emplacementDestinationId?`, `serviceDestinationId?`, `responsableDestinationId?`, `lignes: [{ bienId, observation? }]` (**1 à 500 lignes**, pas de doublon de `bienId`).

Règles par type (décisions à consigner dans `ASSUMPTIONS.md`) :

| Type | Destination obligatoire | Effet à l'exécution |
|---|---|---|
| `TRANSFERT` | `emplacementDestinationId` | `emplacement_id` = destination ; `service_id` et `responsable_id` changent seulement s'ils sont fournis |
| `AFFECTATION` | `responsableDestinationId` | `responsable_id` = destination ; `emplacement_id` et `service_id` changent seulement s'ils sont fournis |
| `RETOUR` | `emplacementDestinationId` de type `ENTREPOT` | `emplacement_id` = destination, `responsable_id` = **null**, `service_id` change seulement s'il est fourni |

- Une destination « non fournie » signifie « inchangé », sauf le cas du `RETOUR` ci-dessus. Si, pour **tous** les biens, rien ne changerait, refuse en 422 (`TRANSFERT_SANS_EFFET`).
- Rattachements : emplacement et service de destination existants et non supprimés ; responsable de destination = utilisateur **actif** ; `motif` obligatoire (texte, 1 à 2 000 caractères).
- **Pour chaque bien** : existe, non supprimé, **dans le périmètre de l'utilisateur** (sinon 404, comme en Phase 4), **pas en statut terminal** (409 `BIEN_SORTI`). Un bien est déjà dans un autre transfert **actif** (`SOUMIS` ou `VALIDE`) → 409 `BIEN_DANS_TRANSFERT_ACTIF` avec `details.transfertReference` et `details.codeBien`. Un même bien peut en revanche figurer dans plusieurs brouillons.
- L'emplacement de destination doit aussi être dans le périmètre de l'utilisateur (sinon 404).
- À la création, chaque ligne enregistre un **instantané de la source** : `emplacement_source_id`, `service_source_id`, `responsable_source_id`, `etat_au_depart` (état du bien). L'en-tête reçoit `service_source_id` si tous les biens ont le même service, sinon `null`.
- `demandeur_id` = utilisateur courant ; `date_demande` = maintenant ; `statut = BROUILLON`.
- Tout est écrit dans une seule transaction (référence, en-tête, lignes).
 
### Modification — `PATCH /transferts/:id`
- Seulement en `BROUILLON` (sinon 409 `TRANSITION_INVALIDE`, message explicite). Si `lignes` est fourni, il **remplace** l'ensemble des lignes (mêmes contrôles qu'à la création, instantané recalculé). Le type ne peut pas changer s'il rend les destinations incohérentes (revalide l'ensemble).

### Circuit et transitions (section 7.3)
```
BROUILLON → SOUMIS → VALIDE → EXECUTE
              ↘ REJETE
Annulation : depuis BROUILLON, SOUMIS ou VALIDE → ANNULE
```
Toute autre transition → 409 `TRANSITION_INVALIDE`, avec un message français citant le statut courant et les statuts autorisés. `REJETE`, `ANNULE` et `EXECUTE` sont terminaux.

- **`soumettre`** : exige au moins une ligne. **Ré-vérifie** pour chaque bien : non terminal, pas dans un autre transfert actif, toujours dans le périmètre, et **rafraîchit l'instantané de la source**. Pour éviter qu'une course laisse un même bien dans deux transferts actifs, **verrouille les lignes `biens_immos` concernées** (`SELECT … FOR UPDATE`, triées par `id` pour éviter les deadlocks) avant la vérification, dans la transaction de soumission.
- **`valider`** : `commentaire?`. **Séparation des tâches** : l'utilisateur qui a créé la demande ne peut pas valider → 403 `AUTO_VALIDATION_INTERDITE` (contrôle applicatif **avant** la contrainte de base `chk_transferts_biens_valideur`). Renseigne `valideur_id`, `date_validation`, `commentaire_validation`.
- **`rejeter`** : `motif` **obligatoire** (stocké dans `commentaire_validation`). Même règle de séparation des tâches que `valider`. Renseigne `valideur_id` et `date_validation`.
- **`annuler`** : `motif?` ; autorisée avant l'exécution. Libère les biens (le statut `ANNULE` les sort des transferts actifs).
- **`executer`** (transaction unique, tout ou rien) :
  1. verrouille les biens concernés (`FOR UPDATE`, triés) ;
  2. pour chaque bien, vérifie qu'il n'est pas en statut terminal (409 `BIEN_SORTI`) et que son emplacement, son service et son responsable **actuels** sont ceux de l'instantané de la ligne ; sinon 409 `BIEN_MODIFIE_DEPUIS_LA_DEMANDE` avec le `codeBien` (le client doit annuler et recréer) ;
  3. applique les destinations de la section « Création » en un `UPDATE` ensemble (pas de boucle de requêtes par bien quand c'est évitable), en incrémentant `version` et `updated_at/updated_by` ;
  4. écrit **une entrée d'audit par bien** via `AuditService.record` : action `TRANSFERT`, `anciennesValeurs` / `nouvellesValeurs` limitées aux champs réellement modifiés (`emplacementId`, `serviceId`, `responsableId`), `referenceExterne` = identifiant du transfert ;
  5. passe le transfert à `EXECUTE`, renseigne `date_execution`.
  - Si une écriture échoue, ni le bien, ni l'audit, ni le statut du transfert ne changent (teste-le).
  - **Campagnes** (section 7.3) : si un bien déplacé appartient au périmètre d'une campagne `EN_COURS`, écris un **avertissement journalisé** (log structuré : campagne, bien, transfert). Pas de blocage. Les tables des campagnes existent déjà ; requête SQL simple, sans module campagnes.

### Suppression et restauration
- `DELETE` : seulement `BROUILLON`, `REJETE` ou `ANNULE` (sinon 409 `TRANSITION_INVALIDE`). Un transfert `EXECUTE`, `SOUMIS` ou `VALIDE` n'est jamais supprimable.
- `POST /:id/restore` : 409 `DEJA_ACTIF` s'il n'est pas supprimé ; 409 si un bien de ses lignes est devenu terminal ou supprimé.
- Les lignes ne portent pas de suppression logique (`TrackedEntity`) : elles suivent leur en-tête.

### Documents du transfert
- `POST /transferts/:id/documents` : mêmes règles que pour les biens (type réel par signature, plafond `taille_max_upload_mo`, SHA-256, doublon sur le même transfert → 409 `DOCUMENT_DEJA_JOINT`, réutilisation d'un fichier identique déjà stocké). Interdit si le transfert est `ANNULE` ou supprimé.
- `DELETE …/documents/:documentId` : interdit une fois le transfert `EXECUTE` ou `ANNULE` (pièces justificatives figées), 409 `TRANSITION_INVALIDE`.
- Le journal d'audit est réservé aux biens (H3-10) : l'ajout ou le retrait d'un document de transfert produit un **log structuré** (utilisateur, transfert, document), pas une ligne de `journal_audit_biens`.

## 4. Périmètre par site (section 5)

Décisions à consigner dans `ASSUMPTIONS.md` :
- Un administrateur voit tout. Un transfert est **visible** pour un non-administrateur si au moins un des sites concernés (site de l'emplacement source de l'une des lignes, ou site de l'emplacement de destination) est dans son périmètre. Sinon : 404 sur le détail, absent des listes.
- **Créer ou modifier** un transfert exige que les biens **et** la destination soient dans le périmètre (404 sinon).
- `valider`, `rejeter`, `executer`, `annuler` exigent la permission correspondante et que le transfert soit visible. Les routes de documents exigent la visibilité du transfert.
- Les autres règles de rôle viennent des permissions (section 7) ; le périmètre d'un `RESPONSABLE_SERVICE` est celui de ses sites (`users_sites`), pas celui de son service.
- Un transfert sans aucun emplacement connu (destination et sources nulles) n'est visible que des administrateurs.

## 5. Liste et détail

- Filtres de `GET /transferts` : `statut` (plusieurs valeurs), `type`, `serviceId` (source **ou** destination), `serviceSourceId`, `serviceDestinationId`, `siteId` (source ou destination), `demandeurId`, `bienId`, `du` / `au` (sur `date_demande`), `search` (référence, motif ; insensible à la casse, `%` et `_` échappés). Tri autorisé : `reference`, `dateDemande`, `statut`, `createdAt` (défaut : `dateDemande` décroissant).
- **Liste allégée** : `id`, `reference`, `type`, `statut`, `motif`, `nombreBiens`, service source et destination `{id, code, libelle}`, emplacement de destination (chemin site → emplacement), `demandeur` et `valideur` `{id, nom, prenom}`, `dateDemande`, `dateValidation`, `dateExecution`, `version`. `nombreBiens` vient d'une agrégation SQL. **Nombre de requêtes constant** quel que soit le nombre de lignes (teste-le).
- **Détail** : en-tête complet, `lignes` (bien `{id, codeBien, designation}`, instantané de la source avec libellés, `etatAuDepart`, `observation`) et `documents` (`id`, `nomOriginal`, `typeDocument`, `mimeType`, `tailleOctets`, `description`), le tout en un nombre de requêtes constant. Aucun chemin disque, aucun hash de fichier dans les réponses.

## 6. Historique d'un bien

L'historique d'un bien (`GET /biens/:id/historique`, Phase 4) doit afficher les actions `TRANSFERT` avec les libellés résolus de l'emplacement, du service et du responsable, et la référence du transfert (résolue à partir de `referenceExterne`). Vérifie que la résolution fonctionne avec cette nouvelle action et ajoute ce qui manque.

## 7. Permissions et rôles

Aucune permission nouvelle : utilise le catalogue (`transferts:read|create|update|delete|restore|soumettre|valider|rejeter|annuler|executer`) et `documents:*` pour les pièces. Matrice attendue (à vérifier, voir étape 0.3) :

| Rôle | Droits sur les transferts |
|---|---|
| `ADMIN` | tout |
| `GESTIONNAIRE_PATRIMOINE` | tout |
| `RESPONSABLE_SERVICE` | lire, créer, modifier, soumettre, valider, rejeter, annuler (pas `executer`, `delete`, `restore`) |
| `AUDITEUR` | lire seulement |
| `AGENT_INVENTAIRE` | aucun |

Documente dans `README.md` qui peut faire quoi. Régénère `docs/ROLES_PERMISSIONS.md` si la matrice change.

## 8. Codes d'erreur (dans `details.code`)

`TRANSITION_INVALIDE`, `AUTO_VALIDATION_INTERDITE`, `BIEN_DANS_TRANSFERT_ACTIF`, `BIEN_SORTI`, `BIEN_MODIFIE_DEPUIS_LA_DEMANDE`, `TRANSFERT_SANS_EFFET`, `CONFLIT_VERSION`, `DOCUMENT_DEJA_JOINT`. Tous les messages sont en français. Un transfert hors périmètre ou inexistant répond 404.

## Tests

- **Unitaires** : table des transitions (toutes les paires statut → action, autorisées et refusées) ; règles de destination par type (`TRANSFERT`, `AFFECTATION`, `RETOUR`) ; calcul de l'effet (inchangé / modifié / `responsable = null` pour le retour) et du cas « sans effet » ; séparation des tâches ; génération de la référence (format, année, dépassement de 99999) ; détection de la dérive entre l'instantané et l'état courant du bien ; calcul du service source de l'en-tête.
- **E2E** (par rôle : `ADMIN`, `GESTIONNAIRE_PATRIMOINE`, `RESPONSABLE_SERVICE`, `AUDITEUR`, `AGENT_INVENTAIRE`) :
  - cycle complet `BROUILLON → SOUMIS → VALIDE → EXECUTE`, avec vérification des biens (emplacement, service, responsable, `version`) et **une ligne d'audit `TRANSFERT` par bien** ;
  - cycles `REJETE` (motif obligatoire) et `ANNULE` (depuis chaque statut autorisé, refusée depuis `EXECUTE`) ;
  - demandeur qui valide ou rejette son propre transfert → 403 `AUTO_VALIDATION_INTERDITE` ;
  - transitions invalides → 409 ; version périmée → 409 `CONFLIT_VERSION` ;
  - un bien dans un transfert actif ne peut pas être soumis dans un autre (409) ; **deux soumissions concurrentes du même bien → une seule réussit** ; un bien `SOUMIS` ou `VALIDE` ne peut plus être modifié (emplacement) ni sorti via `/biens` (garde de la Phase 4) ;
  - bien en statut terminal refusé à la création, à la soumission et à l'exécution ;
  - bien modifié entre la demande et l'exécution → 409 `BIEN_MODIFIE_DEPUIS_LA_DEMANDE`, aucun bien modifié ;
  - **atomicité de l'exécution** : un échec en cours de route (par exemple une erreur d'audit simulée sur le dernier bien) ne laisse **aucun** bien modifié, aucune ligne d'audit et le statut inchangé ;
  - `RETOUR` : destination non `ENTREPOT` refusée ; responsable remis à `null` ;
  - périmètre : utilisateur limité à un site (404 hors périmètre, listes filtrées, destination hors périmètre refusée, administrateur voit tout) ;
  - documents d'un transfert : upload, doublon, téléchargement par un utilisateur autorisé, refus hors périmètre, retrait refusé après exécution, **non-régression des documents des biens** ;
  - liste : filtres, tri, nombre de requêtes constant ; suppression / restauration (statuts autorisés et refusés) ;
  - historique d'un bien après exécution (action, libellés résolus, référence) ;
  - avertissement journalisé quand un bien appartient à une campagne `EN_COURS` (insère la campagne par SQL pour le test) ;
  - identifiants des nouvelles lignes en UUID v7 ;
  - migrations `run → revert → run` si une migration a été ajoutée.
- Aucun test ne vide `journal_audit_biens` (trigger de la Phase 1). Les tests de transferts nettoient leurs propres données par suite.

## Vérifications obligatoires avant de répondre

Exécute réellement et rapporte le résultat :
1. Migrations `run → revert → run`, puis `migration:check` sans écart (même si tu n'as ajouté aucune migration, dis-le).
2. `npm run seed`, `npm run seed:demo` : mêmes comptes qu'avant (pas de doublon).
3. Scénario HTTP réel sur le build compilé, avec **au moins trois comptes** (un gestionnaire qui demande, un responsable de service qui valide, un autre qui exécute) : création d'un brouillon de 3 biens, tentative d'auto-validation (403), soumission, validation, exécution, lecture du détail, historique de l'un des biens (entrée `TRANSFERT`), upload d'un PDF sur le transfert puis téléchargement, tentative de soumettre un bien déjà engagé (409), accès d'un utilisateur limité à un autre site (404). Le scénario **nettoie** ses données et son dossier de stockage.
4. Aucune réponse ni aucun log ne contient de chemin disque, de jeton ou de hash de mot de passe.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` : tout passe.
6. Docker : si disponible, `docker compose up -d --build` puis `/api/health` et un upload de test. S'il ne l'est pas, dis-le explicitement : ne déclare pas cette vérification faite.

## À ne pas faire

- Pas de campagnes d'inventaire, d'amortissement, d'import/export (ni l'export Excel du bon de transfert). Pas de Swagger, pas de `TODO`, pas de code factice.
- Ne modifie aucune migration déjà livrée. Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.
- Aucune écriture sur `biens_immos` qui contourne `AuditService.record`.

## Documentation

Complète `README.md` : routes des transferts avec un exemple d'appel par action (création, soumission, validation, rejet, annulation, exécution, upload `curl`), le tableau des types et de leurs effets, le circuit de statuts, la matrice des droits et le périmètre par site. Complète `docs/ASSUMPTIONS.md` (identifiants `H5-xx`) : règles par type, instantané de la source et détection de dérive, verrouillage des biens, périmètre, suppression, documents, avertissement de campagne.

## Format de ta réponse finale

1. Résultat de l'étape 0 (spécification, refactoring des documents, matrice, hygiène du dépôt).
2. Liste des fichiers clés et leur rôle.
3. Commandes (migrations, seeds, lancement, tests).
4. Résultat des vérifications ci-dessus.
5. Hypothèses et écarts avec la spécification.
6. Phrase finale : « Phase 5 terminée, prêt pour la Phase 6 ».
