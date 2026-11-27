# ASSET PRO — Phase 6 : Campagnes d'inventaire

Tu as livré les Phases 1 à 5. Ce message demande **uniquement la Phase 6** (sections 4.6, 6.6, 7.1 et 7.3 de la spécification) : le déroulé complet d'une campagne d'inventaire (planifier, démarrer, scanner, suivre l'avancement, traiter les écarts, clôturer), avec audit. Ne développe ni l'amortissement, ni l'import/export (Phases 7 et 8). L'export Excel du rapport (`GET /campagnes-inventaire/:id/rapport`) viendra en Phase 8. **Pas de Swagger.**

## Étape 0 — Contrôles préalables (dans cet ordre)

1. **Spécification** : un seul fichier fait foi, `prompt-asset-pro-api.md` (racine du dépôt). La copie `prompt-asset-pro-api (1).md` est obsolète : ne la supprime pas, mais signale-la encore dans ton rapport. Relis les sections 4.6, 6.6, 7.1 et 7.3 et consigne dans `docs/ASSUMPTIONS.md` tout écart avec ce qui est déjà livré (entités `InventoryCampaign`, `CampaignScope`, `CampaignAgent`, `InventoryLine`, `CampaignDocument`, contraintes `chk_campagnes_inventaire_lignes_surplus` et `uq_…_code_scanne`, `NULLS NOT DISTINCT`, enums).
2. **Documents** : le cœur générique de la Phase 5 (`DocumentsService.attach/detach`, `DOCUMENT_LINKS.campagne`) doit servir tel quel pour `campagnes_documents` ; ne le duplique pas. `GET /documents/:id/download` doit aussi accepter un document lié uniquement à une campagne (ou utilisé comme photo de scan), si l'utilisateur voit cette campagne et a `campagnes-inventaire:read`. Les tests des Phases 4 et 5 sur les documents doivent passer sans modification.
3. **Matrice des rôles** : vérifie dans `docs/ROLES_PERMISSIONS.md` que les permissions `campagnes-inventaire:*` sont celles attendues (voir section 8). Si une base existante doit recevoir un droit manquant, utilise une **nouvelle** migration de données (ajouts seulement, `ON CONFLICT DO NOTHING`, règle H4-02). Ne modifie aucune migration déjà livrée.
4. **Avertissement de campagne de la Phase 5** (H5-13) : relis le code qui journalise un avertissement quand un transfert exécuté touche une campagne `EN_COURS`. Il compare des emplacements à des périmètres. Vérifie qu'il reste correct et réutilise la même logique de périmètre (une seule requête SQL de « périmètre → emplacements », pas deux versions).
5. **Hygiène du dépôt** : `storage/` vide, aucun fichier de scénario laissé, base de développement sans donnée de scénario (campagnes, lignes, biens de test). Les tests e2e et scénarios utilisent un `STORAGE_DIR` temporaire (mécanisme de la Phase 5).

## Objectif

Permettre de contrôler physiquement les biens d'un ou de plusieurs sites : une campagne fige la liste des biens attendus, des agents scannent ce qu'ils trouvent, l'API calcule le statut de chaque ligne et l'avancement, un responsable valide les écarts et les applique (avec audit), puis clôture la campagne.

## 1. Modèle et références

- Les tables existent. Si tu as besoin de colonnes ou d'index, fais-le par une **nouvelle** migration (`run → revert → run`, `migration:check` sans écart) et consigne-le. Colonnes recommandées sur `campagnes_inventaire_lignes` : `ecart_valide_par`, `ecart_valide_le`, `ecart_applique_par`, `ecart_applique_le` (nullables) ; elles évitent de réappliquer deux fois un écart. Mets à jour l'entité en conséquence.
- `code` : `INV-{ANNEE}-{SEQUENCE sur 3 chiffres}`, attribué **à la création**, par `nextSequenceValue` (clé `INV-{ANNEE}`, générateur de la Phase 5, ne duplique pas le SQL), dans la même transaction que l'insertion. `ANNEE` = année UTC de création. Documente le comportement au-delà de 999 (Phase 5 : dépassement de 99999 pour les transferts ; garde la même logique).
- `version` (verrou optimiste) : `PATCH` **et chaque action** (`demarrer`, `cloturer`, `annuler`) exigent `version` ; version périmée → 409 `CONFLIT_VERSION`.
- DTO de réponse explicites, aucune entité brute, aucun chemin disque ni hash de fichier.

## 2. Routes (section 6.6)

Préfixe `/api/v1/campagnes-inventaire`. Routes statiques avant `/:id`.

- `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` (suppression logique), `POST /:id/restore`
- `PUT /:id/perimetres`, `PUT /:id/agents`
- `POST /:id/demarrer`, `POST /:id/cloturer`, `POST /:id/annuler`
- `POST /:id/scans` (multipart si photo, JSON sinon), `POST /:id/scans/lot` (JSON)
- `GET /:id/lignes`, `GET /:id/avancement`, `GET /:id/ecarts`
- `POST /:id/ecarts/:ligneId/valider`, `POST /:id/ecarts/appliquer`
- `GET /:id/documents`, `POST /:id/documents` (multipart : `fichier`, `typeDocument`, `description?`), `DELETE /:id/documents/:documentId`

`GET /:id/rapport` n'est **pas** à faire (Phase 8).

## 3. Règles métier

### Création et modification
- Corps de création : `libelle` (1 à 200), `description?`, `dateDebut`, `dateFin` (`dateFin >= dateDebut`, sinon 422), `responsableId` (utilisateur **actif**), `perimetres?`, `agents?` (mêmes formats que les `PUT`, voir plus bas). Statut initial `PLANIFIEE`. Tout dans une transaction.
- `PATCH` : en `PLANIFIEE`, tous les champs ci-dessus ; en `EN_COURS`, seulement `description`, `dateFin` et `responsableId` ; sinon 409 `TRANSITION_INVALIDE` avec message français citant le statut courant.
- **`PUT /:id/perimetres`** : remplace l'ensemble, **seulement en `PLANIFIEE`**. Corps : liste de `{ siteId, localisationId?, zoneId? }`. Validations : site, localisation et zone existent et ne sont pas supprimés ; la localisation appartient au site ; la zone appartient à la localisation ; une zone exige une localisation ; pas de doublon ; **au moins un** élément. Tous les sites doivent être dans le périmètre de l'utilisateur (404 sinon).
- **`PUT /:id/agents`** : remplace l'ensemble, en `PLANIFIEE` ou `EN_COURS` (renforts possibles). Corps : liste de `{ userId, zoneId?, roleCampagne }` (`AGENT` ou `SUPERVISEUR`). Validations : utilisateur actif, non supprimé, **détenant la permission `campagnes-inventaire:scanner`** (sinon 422 `AGENT_SANS_DROIT_DE_SCAN`, trouve le moyen le plus simple de résoudre ses permissions avec l'existant) ; la zone, si fournie, doit appartenir à un périmètre de la campagne ; pas de doublon (`userId`, `zoneId`). Retirer un agent qui a déjà scanné est autorisé : ses lignes restent.

### Démarrage — `POST /:id/demarrer`
- Seulement `PLANIFIEE`. Exige **au moins un périmètre** (422 `PERIMETRE_MANQUANT`). `version` obligatoire. Verrouille la campagne (`SELECT … FOR UPDATE`).
- Génère les lignes `A_VERIFIER` en **un seul `INSERT … SELECT`** : tous les biens **non supprimés**, **non terminaux**, dont l'emplacement appartient au périmètre (site entier, ou localisation, ou zone ; plusieurs lignes de périmètre possibles, sans doublon de bien). `emplacement_theorique_id` = emplacement actuel du bien. Aucune boucle de requêtes par bien.
- Périmètre sans aucun bien → 422 `PERIMETRE_VIDE`, rien n'est créé. Sinon passe en `EN_COURS` (même transaction). Retourne le nombre de lignes générées.
- Deux campagnes `EN_COURS` peuvent se recouvrir (un bien peut figurer dans deux campagnes, une ligne par campagne). Consigne-le, sans bloquer.
- La date du jour n'est pas contrôlée par rapport à `dateDebut` / `dateFin` (informatives). Consigne-le.

### Scan — `POST /:id/scans`
Corps : `codeBarre` (1 à 255), `emplacementConstateId` (obligatoire), `etatConstate?` (enum `AssetCondition`), `commentaire?`, `photo?` (fichier image réel par signature : JPEG, PNG ou WebP, plafond `taille_max_upload_mo`).
- Seulement si la campagne est `EN_COURS` (sinon 409 `TRANSITION_INVALIDE`). Permission `campagnes-inventaire:scanner`. Un `AGENT_INVENTAIRE` doit être **affecté** à la campagne (sinon 403 `AGENT_NON_AFFECTE`) ; s'il n'a que des affectations de zone, l'emplacement constaté doit être dans l'une de ses zones (sinon 403 `ZONE_NON_AFFECTEE`). Un `SUPERVISEUR`, un administrateur et un gestionnaire ne sont pas limités par zone. L'emplacement constaté doit exister, ne pas être supprimé et être dans le périmètre de l'utilisateur (404 sinon).
- **Résolution du code** : réutilise `BarcodesService.findByBarcodeValue` (ne duplique pas). Précise dans `ASSUMPTIONS.md` ce qui est accepté (valeur active, valeur désactivée, `code_bien` brut). Un code qui ne correspond à aucun bien, **ou à un bien hors du périmètre de l'utilisateur**, est traité comme **inconnu**, sans rien révéler du bien.
- **Statut calculé** (fonction pure, testée) :
  1. code inconnu → `SURPLUS`, `bien_id` null, `code_scanne` renseigné ; la ligne est **unique par (`campagne_id`, `code_scanne`)** (re-scan = mise à jour) ;
  2. sinon, si l'emplacement constaté diffère de l'emplacement **actuel** du bien → `DEPLACE` ;
  3. sinon, si `etatConstate` est fourni et diffère de l'état actuel du bien → `ETAT_DIFFERENT` ;
  4. sinon → `TROUVE`.
  Comparer à l'emplacement **actuel** (et pas seulement à l'instantané du démarrage) évite un faux `DEPLACE` quand un transfert a été exécuté pendant la campagne ; l'instantané reste dans `emplacement_theorique_id` pour le rapport. Documente cette décision.
- Un bien connu qui n'a **pas de ligne** dans la campagne (créé ou déplacé dans le périmètre après le démarrage) obtient une ligne créée au scan, avec `emplacement_theorique_id` = emplacement actuel et le statut ci-dessus.
- Un bien en statut terminal scanné est accepté et calculé normalement ; la réponse porte `avertissements: ['BIEN_SORTI']`. Documente-le.
- **Idempotence** : re-scanner le même bien (ou le même code inconnu) met à jour la ligne existante (`INSERT … ON CONFLICT DO UPDATE`), sans doublon, même en concurrence ; le dernier scan l'emporte. Une ligne dont l'écart est déjà **appliqué** ne peut plus être rescannée (409 `ECART_DEJA_APPLIQUE`) ; une ligne dont l'écart est validé mais pas appliqué repasse à `ecart_valide = false` si le nouveau scan change le statut. Documente.
- Réponse **immédiate** : ligne enregistrée (`id`, `statutLigne`, `scanneLe`), bien reconnu `{id, codeBien, designation, emplacementTheorique, etatActuel}` ou `null`, `avertissements`.
- La photo est stockée via le cœur générique des documents (type `PHOTO`), liée à la campagne par `campagnes_documents` et référencée par `photo_document_id`. Un re-scan avec une nouvelle photo remplace la référence ; l'ancienne reste jointe à la campagne.
- Aucune écriture sur `biens_immos`, aucune ligne dans `journal_audit_biens` à un scan simple (consigne le choix : l'audit `INVENTAIRE` est écrit à l'application des écarts, voir plus bas).

### Scans par lot — `POST /:id/scans/lot`
- Corps : `scans` (1 à **200** éléments, mêmes champs que le scan unitaire, sans photo). Mêmes contrôles d'accès que le scan unitaire, évalués une fois.
- Les emplacements, biens et codes sont résolus **par requêtes groupées** (nombre de requêtes constant, teste-le avec 200 éléments).
- Un élément invalide (emplacement inexistant ou hors zone, par exemple) n'empêche pas les autres : la réponse liste un résultat par élément, dans l'ordre (`ok`, `ligne`, `bien`, `avertissements`, ou `erreur: { code, message }`). Si le même code apparaît plusieurs fois dans le lot, le dernier gagne. Tout ce qui est accepté s'écrit dans **une** transaction.

### Avancement — `GET /:id/avancement`
- `total` (lignes théoriques, hors `SURPLUS` sans bien attendu), `traitees` (statut différent de `A_VERIFIER`), `tauxCouverture` (pourcentage arrondi à 2 décimales, 0 si total = 0), nombre de lignes par statut, `surplus`.
- `parZone` (zone de l'emplacement théorique, avec un groupe « sans zone ») et `parAgent` (`scanne_par`, nombre de scans, dernier scan). **Agrégations SQL, nombre de requêtes constant.**

### Lignes et écarts
- `GET /lignes` : filtres `statut` (plusieurs valeurs), `zoneId`, `agentId`, `ecartValide`, `search` (code bien, désignation, code scanné ; insensible à la casse, `%` et `_` échappés), pagination, tri (`statutLigne`, `scanneLe`, `codeBien`, défaut `codeBien`). Chaque ligne : bien `{id, codeBien, designation}` ou null, `codeScanne`, emplacements théorique et constaté (chemin site → localisation → zone → emplacement), `etatConstate`, `statutLigne`, `scannePar {id, nom, prenom}`, `scanneLe`, `ecartValide`, `commentaire`, `photoDocumentId`. Nombre de requêtes constant.
- `GET /ecarts` : lignes en `NON_TROUVE`, `DEPLACE`, `SURPLUS` ou `ETAT_DIFFERENT`, mêmes filtres que `/lignes` plus `ecartValide`. Les lignes `A_VERIFIER` ne sont pas des écarts tant que la campagne n'est pas clôturée. Avec un résumé par type d'écart.
- `POST /ecarts/:ligneId/valider` : permission `valider-ecarts`, campagne `EN_COURS` ou `CLOTUREE`, ligne en écart et non appliquée. Corps : `commentaire?`. Renseigne `ecart_valide = true` (+ `ecart_valide_par/le` si migration). Idempotent. Les lignes `TROUVE` et `A_VERIFIER` ne se valident pas (422 `PAS_UN_ECART`).
- `POST /ecarts/appliquer` : permission `appliquer-ecarts`. Corps : `ligneIds?` (par défaut : toutes les lignes validées et non appliquées de la campagne). Effets, **dans une transaction unique** :
  - `DEPLACE` → `emplacement_id` du bien = emplacement constaté ; `ETAT_DIFFERENT` → état du bien = état constaté ; une ligne `DEPLACE` avec un état constaté différent applique aussi l'état ;
  - `NON_TROUVE` et `SURPLUS` : **aucune modification de bien** (pas de sortie ni de création automatique) ; la ligne est marquée appliquée « sans effet » ; documente.
  - chaque bien modifié : `version` incrémentée, `updated_at/updated_by`, et **une ligne d'audit par bien** via `AuditService.record`, action `INVENTAIRE`, différentiel limité aux champs modifiés, `referenceExterne` = identifiant de la campagne. Aucune écriture sur `biens_immos` ne contourne `AuditService.record`.
  - Une ligne est **ignorée** (listée dans `ignorees` avec `code` et `codeBien`, sans faire échouer le reste) si : le bien est dans un transfert **actif** (`BIEN_DANS_TRANSFERT_ACTIF`), le bien est terminal ou supprimé (`BIEN_SORTI` / `BIEN_INDISPONIBLE`), l'emplacement constaté est hors du périmètre de l'utilisateur ou supprimé. Verrouille les biens concernés (`FOR UPDATE`, triés par `id`).
  - Une ligne non validée dans `ligneIds` → 422 `ECART_NON_VALIDE`, rien n'est appliqué.
  - Une erreur d'écriture ne laisse aucun bien, audit ou ligne modifié (teste-le).
  - Réponse : `appliquees` (nombre), `ignorees`, `sansEffet`.

### Clôture — `POST /:id/cloturer`
- Corps : `version`, `forcer?` (booléen, défaut false). Seulement `EN_COURS`.
- S'il reste des lignes `A_VERIFIER` et `forcer` n'est pas vrai → 409 `LIGNES_A_VERIFIER` avec `details.nombre`. Avec `forcer=true` : exige la permission `forcer-cloture` (sinon 403) ; les lignes `A_VERIFIER` passent à `NON_TROUVE` (un seul `UPDATE`), puis la clôture continue.
- Renseigne `statut = CLOTUREE`, `date_cloture`, `cloture_par`, incrémente `version`. Tout ou rien (teste-le).
- Après clôture : plus de scan, plus de modification de lignes ; `valider` et `appliquer` restent possibles (traitement des écarts après clôture). Documente.
- La clôture n'impose pas que tous les écarts soient validés ou appliqués. Documente.

### Annulation, suppression, restauration
- `POST /:id/annuler` : `version`, `motif?` ; depuis `PLANIFIEE` ou `EN_COURS` (permission `update`, pas de permission dédiée : consigne-le). Les lignes sont conservées. `CLOTUREE` et `ANNULEE` sont terminaux.
- `DELETE` : seulement `PLANIFIEE` ou `ANNULEE` ; sinon 409 `TRANSITION_INVALIDE`. `POST /:id/restore` : 409 `DEJA_ACTIF` s'il n'est pas supprimé.
- Une campagne `EN_COURS` ou `CLOTUREE` n'est jamais supprimable.

### Documents de la campagne
Mêmes règles que pour les transferts : type réel par signature, plafond, SHA-256, doublon sur la même campagne → 409 `DOCUMENT_DEJA_JOINT`, interdit si la campagne est `ANNULEE` ou supprimée. Retrait interdit une fois la campagne `CLOTUREE` ou `ANNULEE` (pièces figées), 409 `TRANSITION_INVALIDE`. Journal d'audit réservé aux biens : un **log structuré** (utilisateur, campagne, document). Les photos de scan sont des documents de la campagne : leur retrait n'est possible que si aucune ligne ne les référence (409 `DOCUMENT_UTILISE`).

### Transitions (section 7.3)
```
PLANIFIEE → EN_COURS → CLOTUREE
PLANIFIEE | EN_COURS → ANNULEE
```
Toute autre transition → 409 `TRANSITION_INVALIDE`, avec un message français citant le statut courant et les statuts autorisés.

## 4. Périmètre par site (section 5)

Décisions à consigner :
- Un administrateur voit tout. Une campagne est **visible** pour un non-administrateur si au moins un des sites de ses périmètres est dans le sien, **ou** s'il est affecté à la campagne comme agent. Sinon 404 sur le détail, absente des listes.
- **Créer ou modifier** une campagne ou ses périmètres exige que tous les sites concernés soient dans le périmètre de l'utilisateur (404 sinon).
- Un agent affecté voit la campagne, ses lignes et son avancement ; il ne voit pas les campagnes auxquelles il n'est pas affecté et dont aucun site n'est dans le sien.
- Les routes de documents, de lignes, d'écarts et d'avancement exigent la visibilité de la campagne. Un administrateur n'a pas besoin d'être affecté.

## 5. Liste et détail

- `GET /` : filtres `statut` (plusieurs valeurs), `responsableId`, `siteId`, `agentId`, `du` / `au` (sur `dateDebut`), `search` (code, libellé ; insensible à la casse, `%` et `_` échappés). Tri : `code`, `dateDebut`, `dateFin`, `statut`, `createdAt` (défaut : `dateDebut` décroissant). Liste allégée : `id`, `code`, `libelle`, `statut`, `dateDebut`, `dateFin`, `responsable {id, nom, prenom}`, `nombreLignes`, `nombreTraitees`, `tauxCouverture`, `version`. **Nombre de requêtes constant**, teste-le.
- `GET /:id` : en-tête complet, `perimetres` (site, localisation, zone avec `{id, code, libelle}`), `agents` (`{user {id, nom, prenom}, zone, roleCampagne}`), `documents` (`id`, `nomOriginal`, `typeDocument`, `mimeType`, `tailleOctets`, `description`), résumé d'avancement. Nombre de requêtes constant.

## 6. Historique d'un bien

L'historique d'un bien (`GET /biens/:id/historique`) doit afficher les actions `INVENTAIRE` avec les valeurs modifiées et la **référence de la campagne** (`campagne: { id, code } | null`, résolue à partir de `referenceExterne`, en une seule requête pour toute la page, comme pour les transferts). Vérifie que `GET /audit/biens` l'affiche aussi.

## 7. Codes d'erreur (dans `details.code`)

`TRANSITION_INVALIDE`, `CONFLIT_VERSION`, `PERIMETRE_MANQUANT`, `PERIMETRE_VIDE`, `AGENT_SANS_DROIT_DE_SCAN`, `AGENT_NON_AFFECTE`, `ZONE_NON_AFFECTEE`, `LIGNES_A_VERIFIER`, `ECART_NON_VALIDE`, `ECART_DEJA_APPLIQUE`, `PAS_UN_ECART`, `BIEN_DANS_TRANSFERT_ACTIF`, `BIEN_SORTI`, `BIEN_INDISPONIBLE`, `DOCUMENT_DEJA_JOINT`, `DOCUMENT_UTILISE`, `DEJA_ACTIF`. Tous les messages sont en français. Une campagne hors périmètre ou inexistante répond 404.

## 8. Permissions et rôles

Aucune permission nouvelle : utilise le catalogue (`campagnes-inventaire:read|create|update|delete|restore|demarrer|scanner|valider-ecarts|appliquer-ecarts|cloturer|forcer-cloture`) et `documents:*` pour les pièces. Matrice attendue (à vérifier, voir étape 0.3) :

| Rôle | Droits sur les campagnes |
|---|---|
| `ADMIN` | tout |
| `GESTIONNAIRE_PATRIMOINE` | tout |
| `RESPONSABLE_SERVICE` | lire seulement |
| `AGENT_INVENTAIRE` | lire et scanner (campagnes auxquelles il est affecté) |
| `AUDITEUR` | lire seulement |

Les routes de documents exigent `campagnes-inventaire:read` **et** la permission `documents:*` correspondante, comme pour les transferts. Documente dans `README.md` qui peut faire quoi. Régénère `docs/ROLES_PERMISSIONS.md` si la matrice change (`npm run docs:roles`, jamais prettier sur ce fichier).

## Tests

- **Unitaires** : calcul du statut d'une ligne (inconnu, déplacé, état différent, trouvé, priorité entre les cas, état constaté absent, comparaison avec l'emplacement actuel) ; table des transitions de campagne (toutes les paires, autorisées et refusées) ; génération du code `INV-AAAA-NNN` (format, année, dépassement) ; calcul de l'avancement (taux, total à 0, arrondi) ; validation des périmètres (hiérarchie site / localisation / zone) ; calcul de l'effet d'un écart à l'application (déplacé, état, non trouvé, surplus) ; règle de zone d'un agent.
- **E2E** (par rôle : `ADMIN`, `GESTIONNAIRE_PATRIMOINE`, `RESPONSABLE_SERVICE`, `AUDITEUR`, `AGENT_INVENTAIRE`) :
  - **déroulé complet** : création → périmètres → agents → démarrage (lignes générées = biens du périmètre, hors biens terminaux et supprimés) → scans (trouvé, déplacé, état différent, surplus) → avancement → écarts → validation → application (biens modifiés, version incrémentée, **une ligne d'audit `INVENTAIRE` par bien**) → clôture ;
  - démarrage : périmètre manquant, périmètre vide, hors `PLANIFIEE` ; périmètre modifiable seulement en `PLANIFIEE` ; agents modifiables en `EN_COURS` ;
  - scan : idempotence (re-scan sans doublon, **deux scans concurrents du même bien → une seule ligne**), code inconnu → `SURPLUS` unique par code, bien hors périmètre utilisateur traité comme inconnu sans fuite, bien terminal → avertissement, faux `DEPLACE` évité après un transfert exécuté pendant la campagne, photo (type réel, taille) et téléchargement par un utilisateur autorisé, refus hors périmètre ;
  - agent non affecté (403), agent hors de sa zone (403), `SUPERVISEUR` non limité par zone, `AGENT_INVENTAIRE` ne peut ni créer, ni démarrer, ni valider, ni clôturer ;
  - lot de 200 scans : un élément invalide n'empêche pas les autres, nombre de requêtes constant, plafond (201 → 422) ;
  - application des écarts : biens dans un transfert actif ou terminaux **ignorés** sans bloquer le reste, ligne non validée → 422, **atomicité** (échec d'audit simulé sur le dernier bien → aucun bien, audit ou ligne modifié), double application → rien de plus ;
  - clôture : refus avec lignes `A_VERIFIER` (409 + nombre), `forcer` sans permission (403), `forcer` avec permission (lignes → `NON_TROUVE`), atomicité, plus de scan après clôture, valider et appliquer encore possibles ;
  - version périmée → 409 `CONFLIT_VERSION` ; transitions invalides → 409 ; annulation (depuis chaque statut autorisé, refusée depuis `CLOTUREE`) ; suppression / restauration (statuts autorisés et refusés) ;
  - périmètre (utilisateur limité à un site : 404 hors périmètre, listes filtrées, agent affecté voit sa campagne, administrateur voit tout) ;
  - documents d'une campagne : upload, doublon, retrait refusé après clôture, **non-régression des documents des biens et des transferts** ;
  - liste, lignes, écarts, avancement : filtres, tri, pagination, nombre de requêtes constant ;
  - historique d'un bien après application (action `INVENTAIRE`, référence de campagne) ;
  - non-régression : l'avertissement de transfert sur campagne `EN_COURS` (Phase 5) fonctionne avec une campagne créée par l'API ;
  - identifiants des nouvelles lignes en UUID v7 ;
  - migrations `run → revert → run` si une migration a été ajoutée.
- Aucun test ne vide `journal_audit_biens` (trigger de la Phase 1). Les tests de campagnes nettoient leurs propres données par suite ; adapte `resetSecurityData` si de nouvelles dépendances l'exigent.

## Vérifications obligatoires avant de répondre

Exécute réellement et rapporte le résultat :
1. Migrations `run → revert → run`, puis `migration:check` sans écart (même si tu n'as ajouté aucune migration, dis-le). Précise sur quelle base chaque commande a tourné.
2. `npm run seed`, `npm run seed:demo` : mêmes comptes qu'avant (pas de doublon).
3. Scénario HTTP réel sur le build compilé, avec **au moins trois comptes** (un gestionnaire qui crée et clôture, un agent d'inventaire qui scanne, un utilisateur limité à un autre site) : création d'une campagne avec périmètre et agent, démarrage, scans (un trouvé, un déplacé, un surplus, un avec photo), avancement, tentative de clôture (409), validation et application d'un écart, clôture, lecture du détail, historique d'un bien (entrée `INVENTAIRE`), téléchargement de la photo, accès de l'utilisateur limité (404), agent non affecté (403). Le scénario **nettoie** ses données et son dossier de stockage.
4. Aucune réponse ni aucun log ne contient de chemin disque, de jeton ou de hash de mot de passe.
5. `npm run lint`, `npm run typecheck`, `npx prettier --check src test`, `npm test`, `npm run test:e2e` : tout passe.
6. Docker : si disponible, `docker compose up -d --build` puis `/api/health` et un scan avec photo. S'il ne l'est pas, dis-le explicitement : ne déclare pas cette vérification faite.

## À ne pas faire

- Pas d'amortissement, d'import/export (ni le rapport Excel de la campagne). Pas de Swagger, pas de `TODO`, pas de code factice.
- Ne modifie aucune migration déjà livrée. Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.
- Aucune écriture sur `biens_immos` qui contourne `AuditService.record`.
- Ne lance pas `prettier --write` sur `docs/` ni sur le `README.md` sans vérifier ensuite le diff (la Phase 5 a reformaté des tableaux markdown) ; ne lance jamais prettier sur `docs/ROLES_PERMISSIONS.md`.

## Documentation

Complète `README.md` : routes des campagnes avec un exemple d'appel par action (création, périmètres, agents, démarrage, scan avec et sans photo, lot, avancement, écarts, validation, application, clôture, forçage, annulation, upload `curl`), le circuit de statuts, le tableau des statuts de ligne et de leur calcul, la matrice des droits et le périmètre par site. Complète `docs/ASSUMPTIONS.md` (identifiants `H6-xx`) : lignes générées au démarrage, calcul du statut et comparaison avec l'emplacement actuel, bien hors périmètre ou terminal, idempotence, zones des agents, écarts (validation, application, sans effet), clôture et forçage, périmètre, suppression, documents et photos, audit `INVENTAIRE`, migration éventuelle.

## Format de ta réponse finale

1. Résultat de l'étape 0 (spécification, documents, matrice, avertissement de la Phase 5, hygiène du dépôt).
2. Liste des fichiers clés et leur rôle.
3. Commandes (migrations, seeds, lancement, tests).
4. Résultat des vérifications ci-dessus.
5. Hypothèses et écarts avec la spécification.
6. Phrase finale : « Phase 6 terminée, prêt pour la Phase 7 ».

