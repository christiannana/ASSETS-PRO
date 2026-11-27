# ASSET PRO

Dépôt unique de la gestion du patrimoine. Chaque application reste dans son dossier et conserve son propre `README` et son `.gitignore`.

| Dossier | Rôle | Démarrage |
| --- | --- | --- |
| [`api_assets_pro`](api_assets_pro) | API NestJS, PostgreSQL | [README](api_assets_pro/README.md) — `http://localhost:3000` |
| [`admin_assets_pro`](admin_assets_pro) | Administration Angular | [README](admin_assets_pro/README.md) — `http://localhost:4200` |
| [`assets_pro_mobile`](assets_pro_mobile) | Inventaire Flutter | [README](assets_pro_mobile/README.md) |
| [`docs`](docs) | Cadrage, catalogue et modèle de données | |

L'admin appelle l'API. Le mobile enregistre pour l'instant les inventaires dans une base SQLite locale, sans appel réseau.

## Lancer en local

Depuis le dossier de l'application concernée :

```bash
cd api_assets_pro
cp .env.example .env
docker compose up -d --build
```

```bash
cd admin_assets_pro
npm install
npm start
```

```bash
cd assets_pro_mobile
flutter pub get
flutter run
```

Les commandes Git (`status`, `commit`, `push`) fonctionnent depuis la racine ou depuis n'importe quel sous-dossier : le dépôt est unique. `node_modules`, les builds, les fichiers `.env` et les dossiers générés par Flutter ne sont pas versionnés.
