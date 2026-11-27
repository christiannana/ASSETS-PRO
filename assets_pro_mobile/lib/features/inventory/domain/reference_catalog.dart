class CategoryOption {
  const CategoryOption({
    required this.id,
    required this.libelle,
    required this.familleLibelle,
    required this.nature,
  });

  final String id;
  final String libelle;
  final String familleLibelle;
  final String nature;
}

class PlaceOption {
  const PlaceOption({
    required this.id,
    required this.libelle,
    required this.chemin,
    required this.siteNom,
  });

  final String id;
  final String libelle;
  final String chemin;
  final String siteNom;
}

class NamedOption {
  const NamedOption({required this.id, required this.libelle});

  final String id;
  final String libelle;
}

/// Stand-in for the referential endpoints until the API is connected.
abstract final class ReferenceCatalog {
  static const categories = <CategoryOption>[
    CategoryOption(
      id: 'cat-informatique',
      libelle: 'Ordinateurs portables',
      familleLibelle: 'Matériel informatique',
      nature: 'MATERIEL_INFORMATIQUE',
    ),
    CategoryOption(
      id: 'cat-mobilier',
      libelle: 'Mobilier de bureau',
      familleLibelle: 'Mobilier et équipement',
      nature: 'MOBILIER_EQUIPEMENT',
    ),
    CategoryOption(
      id: 'cat-vehicule',
      libelle: 'Véhicules de service',
      familleLibelle: 'Véhicules',
      nature: 'VEHICULE',
    ),
    CategoryOption(
      id: 'cat-technique',
      libelle: 'Équipements techniques',
      familleLibelle: 'Mobilier et équipement',
      nature: 'MOBILIER_EQUIPEMENT',
    ),
  ];

  static const places = <PlaceOption>[
    PlaceOption(
      id: 'emp-dla-accueil',
      libelle: 'Bureau accueil',
      chemin: 'Douala · Bâtiment principal · Accueil',
      siteNom: 'Douala',
    ),
    PlaceOption(
      id: 'emp-dla-allee',
      libelle: 'Allée 1',
      chemin: 'Douala · Entrepôt · Zone A',
      siteNom: 'Douala',
    ),
    PlaceOption(
      id: 'emp-yde-direction',
      libelle: 'Open space direction',
      chemin: 'Yaoundé · Siège · Direction',
      siteNom: 'Yaoundé',
    ),
  ];

  static const services = <NamedOption>[
    NamedOption(id: 'srv-dg', libelle: 'Direction générale'),
    NamedOption(id: 'srv-info', libelle: 'Informatique'),
    NamedOption(id: 'srv-log', libelle: 'Logistique'),
  ];

  static const costCenters = <NamedOption>[
    NamedOption(id: 'cc-info', libelle: 'CC-INFO'),
    NamedOption(id: 'cc-log', libelle: 'CC-LOG'),
  ];

  static const suppliers = <NamedOption>[
    NamedOption(id: 'fou-camtel', libelle: 'Camtel Équipements'),
    NamedOption(id: 'fou-mobilier', libelle: 'Mobilier Plus'),
  ];

  static const currencies = <String>['XAF', 'EUR', 'USD'];

  static CategoryOption? category(String? id) {
    for (final item in categories) {
      if (item.id == id) return item;
    }
    return null;
  }

  static PlaceOption? place(String? id) {
    for (final item in places) {
      if (item.id == id) return item;
    }
    return null;
  }

  static NamedOption? service(String? id) => _named(services, id);
  static NamedOption? costCenter(String? id) => _named(costCenters, id);
  static NamedOption? supplier(String? id) => _named(suppliers, id);

  static NamedOption? _named(List<NamedOption> items, String? id) {
    for (final item in items) {
      if (item.id == id) return item;
    }
    return null;
  }
}
