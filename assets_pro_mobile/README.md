# ASSETS PRO Mobile

Application Flutter d'inventaire du patrimoine. La couleur principale est le bleu acier `#2C517E`, la couleur secondaire le jaune or `#F9B322`. Elle appelle l'API (`POST /auth/login`, biens, inventaires).

L'adresse par défaut est `http://192.168.243.177:3000/api/v1`, l'adresse Wi-Fi de la machine de développement.

## Lancer

```bash
flutter pub get
flutter run
```

La connexion accepte le matricule ou l'e-mail, avec le mot de passe du compte. Le bouton flottant propose de créer un bien ou de scanner un code pour l'inventorier.

## Lancer

```bash
flutter pub get
flutter run
```

## Structure

```
lib/
  main.dart                         démarrage, session en mémoire
  app/assets_pro_app.dart           thème, locale française, routes
  core/theme/                       palette et ThemeData
  core/routing/                     connexion et menu
  core/session/                     session non persistée
  core/widgets/                     logo
  features/auth/                    écran de connexion
  features/home/                    menu de l'agent
  features/inventory/               scan, fiche et base SQLite
assets/brand/logo.png               logo de l'application
```

La connexion locale vit dans `lib/features/auth/data/local_sign_in.dart`. Le scan enregistre le bien dans SQLite (`assets_pro.db`), sans appel à l'API. Les listes de catégorie, d'emplacement, de service, de centre de coûts et de fournisseur sont simulées.
