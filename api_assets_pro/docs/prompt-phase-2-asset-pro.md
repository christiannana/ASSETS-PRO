# ASSET PRO — Phase 2 : Sécurité (authentification, utilisateurs, rôles, permissions)

Tu as déjà reçu la spécification complète « PROJET ASSET PRO » et tu as livré la Phase 1 (35 tables migrées, infrastructure transverse). Ce message demande **uniquement la Phase 2** (section 11). Ne développe aucun module de référentiel ni de biens : ce sera pour les phases suivantes. **Pas de Swagger.**

## Étape 0 — Contrôle de cohérence avec la spécification (à faire en premier)

Le rapport de la Phase 1 indique que `jetons_reinitialisation` et les colonnes de verrouillage de `users` n'étaient « pas dans la spécification » et nomme la colonne `tentatives_echouees`. Or la section 4.1 de la spécification définit :
- `users` : `tentatives_echec` (int, défaut 0) et `verrouille_jusqu_a`,
- `jetons_reinitialisation` : `user_id`, `token_hash`, `expires_at`, `utilise_le`, `ip`.

Compare ces trois tables (`users`, `refresh_tokens`, `jetons_reinitialisation`) avec la section 4.1. Pour chaque écart de nom ou de colonne, **aligne la base sur la spécification** par une **nouvelle migration** (ne modifie pas la migration initiale) et consigne-le dans `docs/ASSUMPTIONS.md`. Si tu juges qu'un écart est préférable, garde-le et justifie-le. Ensuite seulement, passe aux tâches suivantes.

## Objectif

Une authentification complète et sûre, la gestion des utilisateurs, des rôles et des permissions, et un seed idempotent. À la fin, les phases suivantes n'auront qu'à poser `@RequirePermissions(...)` sur leurs routes.

## À réaliser

### 1. Authentification (module `auth`, section 5)
- `POST /auth/login` (email + mot de passe) → `accessToken` (15 min) et `refreshToken` (7 jours), tous deux dans le **corps JSON** (pas de cookie).
- Le refresh token est un **JWT signé avec `JWT_REFRESH_SECRET`**, dont le `jti` est l'identifiant de sa ligne dans `refresh_tokens`. Seul son **hash** est stocké.
- `POST /auth/refresh` : **rotation à chaque usage** (l'ancien jeton est révoqué, `remplace_par_id` renseigné). Si un jeton **déjà révoqué** est présenté (réutilisation), révoque **tous** les jetons actifs de l'utilisateur et renvoie 401.
- `POST /auth/logout` (révoque le jeton fourni), `GET /auth/me` (utilisateur, rôles, permissions, sites accessibles).
- `POST /auth/change-password` : vérifie l'ancien mot de passe, applique la politique, passe `doit_changer_mdp` à false, révoque les autres refresh tokens.
- `POST /auth/forgot-password` et `POST /auth/reset-password` : jeton à usage unique (hash stocké, expiration 1 h, `utilise_le`), invalidation des anciens jetons de l'utilisateur lors d'une nouvelle demande, révocation des refresh tokens après réinitialisation.
- Envoi d'email derrière l'interface `MailService`, avec deux implémentations choisies par variable d'environnement : `LogMailService` (développement et tests, écrit le message dans les logs) et `SmtpMailService` (nodemailer).
- **Politique de mot de passe** : 10 caractères minimum, majuscule, minuscule, chiffre, symbole. Hachage `argon2`.
- **Verrouillage** : après 5 échecs consécutifs, compte verrouillé pendant la durée du paramètre `duree_verrouillage_connexion_min` (valeur par défaut 15). Un succès remet le compteur à zéro.
- **Pas de fuite d'information** : login et forgot-password renvoient le même message générique que l'email existe ou non, avec un temps de réponse comparable (vérification factice du hash si l'utilisateur est inconnu).
- Tant que `doit_changer_mdp = true`, l'utilisateur ne peut appeler que `/auth/change-password`, `/auth/me` et `/auth/logout` ; le reste renvoie 403 avec un code d'erreur explicite.
- Un compte `actif = false` ne peut ni se connecter ni se rafraîchir ; sa désactivation révoque tous ses refresh tokens.
- Limitation de débit plus stricte sur `/auth/*` que sur le reste de l'API.

### 2. Autorisations (section 5)
- Guard JWT **global** avec décorateur `@Public()`, décorateur `@CurrentUser()`.
- `@RequirePermissions('ressource:action')` + `PermissionsGuard`. Permissions d'un utilisateur = **union des permissions de tous ses rôles**.
- Les permissions sont lues en base avec un **cache mémoire court (60 s)**, invalidé quand les rôles, les permissions ou les affectations changent.
- `SiteScopeService` : retourne la liste des sites autorisés d'un utilisateur (`users_sites`), ou « tous » pour un administrateur. Elle sera utilisée par les modules suivants ; teste-la unitairement.
- Lecture seule du paramètre : crée dans `settings/` un `SettingsService.get(cle)` avec cache (les endpoints `/parametres` viendront en Phase 3).

### 3. Utilisateurs, rôles, permissions (section 6.1)
- `users` : liste paginée avec recherche et filtres (service, rôle, site, actif), détail, création, modification, suppression logique, restauration, activation / désactivation, déverrouillage, `PUT /users/:id/roles`, `PUT /users/:id/sites`. À la création, l'administrateur fournit un mot de passe initial (soumis à la politique) et `doit_changer_mdp` vaut true.
- `roles` : CRUD, `GET /roles/:id` avec ses permissions, `PUT /roles/:id/permissions`, `GET /permissions`.
- Garde-fous : un rôle `systeme` ne peut pas être supprimé ; le rôle `ADMIN` conserve toujours toutes les permissions ; on ne peut pas supprimer ni désactiver son propre compte ; on ne peut pas retirer le rôle `ADMIN` au dernier administrateur actif.
- Aucune réponse ne contient `mot_de_passe_hash`, ni de token, ni de hash.

### 4. Seed idempotent (`npm run seed`, rejouable sans doublon)
- **Permissions** : pour chaque ressource, les actions `read`, `create`, `update`, `delete`, `restore`, plus les actions spécifiques décrites en section 6 (ex. `biens:sortie`, `transferts:soumettre|valider|rejeter|annuler|executer`, `campagnes-inventaire:demarrer|cloturer|forcer-cloture|appliquer-ecarts|scanner`, `amortissements:calculer|verrouiller`, `import-export:importer|exporter`, `audit:read`, `parametres:read|update`). La ressource est le premier segment de la route.
- **Rôles** (section 5) avec leur matrice de permissions : `ADMIN`, `GESTIONNAIRE_PATRIMOINE`, `RESPONSABLE_SERVICE`, `AGENT_INVENTAIRE`, `AUDITEUR` (lecture seule). Documente la matrice dans `docs/ROLES_PERMISSIONS.md`.
- **Administrateur initial** : email et mot de passe lus dans l'environnement (`ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, à ajouter à `.env.example` et à la validation Joi), `doit_changer_mdp = true`. Aucun mot de passe en dur.
- **Paramètres par défaut** dans `parametres` : `devise_defaut` = `XAF`, `amortissement_prorata` = `MOIS`, `coefficients_degressifs` = `{"3-4":1.25,"5-6":1.75,"7+":2.25}`, `taille_max_upload_mo` = 20, `duree_verrouillage_connexion_min` = 15.

## Tests

- **Unitaires** : politique de mot de passe, verrouillage, rotation et détection de réutilisation des refresh tokens, hachage des jetons, union des permissions, `SiteScopeService`, garde-fous des rôles et utilisateurs.
- **E2E** : login / refresh avec rotation / réutilisation d'un jeton révoqué / logout ; verrouillage après 5 échecs ; flux complet mot de passe oublié puis réinitialisation ; changement de mot de passe obligatoire ; accès refusé (403) et accordé selon le rôle ; CRUD utilisateurs et rôles ; compte désactivé ; seed exécuté deux fois sans doublon ; aucun secret dans les réponses.
- **Attention aux tests** : la table `journal_audit_biens` interdit `UPDATE`, `DELETE` et `TRUNCATE` (trigger de la Phase 1). Ton utilitaire de remise à zéro entre les tests ne doit donc jamais la vider : isole les tests par suite (schéma ou base dédiée, ou purge des seules tables concernées).

## Vérifications obligatoires avant de répondre

Exécute réellement et rapporte le résultat :
1. Migrations `run` → `revert` → `run`, puis `migration:check` sans changement.
2. `npm run seed` exécuté **deux fois** : mêmes comptes de lignes (permissions, rôles, administrateur, paramètres).
3. Scénario réel avec appels HTTP : login de l'administrateur, `/auth/me`, changement de mot de passe, création d'un utilisateur `AGENT_INVENTAIRE`, refus 403 sur une route d'administration, refresh avec rotation.
4. Recherche dans le code et dans les réponses des tests : aucun `mot_de_passe_hash`, aucun token ni secret dans les logs.
5. `npm run lint`, `npm test`, `npm run test:e2e` : tout doit passer.

## À ne pas faire

- Aucun CRUD de sites, services, catégories, biens, etc. (Phases 3 et suivantes) ; aucun endpoint `/parametres` (Phase 3).
- Pas de Swagger, pas de `TODO`, pas de code factice.
- Ne renomme, ne supprime et n'ajoute aucune table sans le signaler dans `docs/ASSUMPTIONS.md`.

## Format de ta réponse finale

1. Résultat de l'Étape 0 (écarts trouvés, migration créée).
2. Liste des fichiers clés et leur rôle.
3. Commandes (migrations, seed, lancement, tests).
4. Résultat des vérifications ci-dessus.
5. Hypothèses et écarts avec la spécification.
6. Phrase finale : « Phase 2 terminée, prêt pour la Phase 3 ».