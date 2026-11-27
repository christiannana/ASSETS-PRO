# ASSETS PRO Mobile

Application Flutter d'inventaire du patrimoine. Elle partage la couleur `#0F6CBD` et le nom **ASSETS PRO** avec l'admin web. Aucun appel réseau n'est fait pour le moment : la session reste en mémoire.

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
assets/brand/logo.jpg               logo de l'application
```

La connexion locale vit dans `lib/features/auth/data/local_sign_in.dart`. Le scan enregistre le bien dans SQLite (`assets_pro.db`), sans appel à l'API. Les listes de catégorie, d'emplacement, de service, de centre de coûts et de fournisseur sont simulées.
