class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.userId,
    required this.prenom,
    required this.nom,
    required this.matricule,
  });

  final String accessToken;
  final String refreshToken;
  final String userId;
  final String prenom;
  final String nom;
  final String? matricule;

  String get displayName => '$prenom $nom'.trim();
}

class NamedRef {
  const NamedRef({required this.id, required this.label});

  final String id;
  final String label;
}

class ScannedAsset {
  const ScannedAsset({
    required this.id,
    required this.codeBien,
    required this.designation,
    required this.etat,
  });

  final String id;
  final String codeBien;
  final String designation;
  final String etat;
}

class HomeEntry {
  const HomeEntry({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.kind,
    required this.at,
    required this.review,
  });

  final String id;
  final String title;
  final String subtitle;
  final String kind;
  final DateTime at;
  final bool review;
}
