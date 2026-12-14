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
  const NamedRef({
    required this.id,
    required this.label,
    this.code,
    this.title,
  });

  final String id;
  final String label;

  /// Short reference, shown apart from [title] in choice sheets.
  final String? code;

  /// Human name, shown apart from [code] in choice sheets.
  final String? title;
}

class ScannedAsset {
  const ScannedAsset({
    required this.id,
    required this.codeBien,
    required this.designation,
    required this.etat,
    this.siteId,
    this.siteLabel,
    this.zoneId,
    this.zoneLabel,
    this.emplacementId,
    this.emplacementLabel,
  });

  final String id;
  final String codeBien;
  final String designation;
  final String etat;
  final String? siteId;
  final String? siteLabel;
  final String? zoneId;
  final String? zoneLabel;
  final String? emplacementId;
  final String? emplacementLabel;

  factory ScannedAsset.fromJson(
    Map<String, dynamic> body, {
    required String fallbackCode,
  }) {
    final location = _asMap(body['emplacement']);
    final site = _asMap(location?['site']);
    final zone = _asMap(location?['zone']);
    final place = _asMap(location?['emplacement']);
    return ScannedAsset(
      id: body['id'] as String,
      codeBien: body['codeBien'] as String? ?? fallbackCode,
      designation: body['designation'] as String? ?? 'Bien',
      etat: body['etat'] as String? ?? 'BON',
      siteId: _idOf(site),
      siteLabel: _labelOf(site),
      zoneId: _idOf(zone),
      zoneLabel: _labelOf(zone),
      emplacementId: _idOf(place),
      emplacementLabel: _labelOf(place),
    );
  }
}

/// Latest constat already stored for an asset, if any.
class PriorInventory {
  const PriorInventory({required this.at, this.author});

  final DateTime? at;
  final String? author;
}

Map<String, dynamic>? _asMap(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return null;
}

String? _idOf(Map<String, dynamic>? node) {
  final id = node?['id'];
  if (id is! String || id.isEmpty) return null;
  return id;
}

String? _labelOf(Map<String, dynamic>? node) {
  if (node == null) return null;
  final code = node['code']?.toString().trim() ?? '';
  final name = (node['nom'] ?? node['libelle'])?.toString().trim() ?? '';
  final label = [
    if (code.isNotEmpty) code,
    if (name.isNotEmpty) name,
  ].join(' — ');
  return label.isEmpty ? null : label;
}

class HomeEntry {
  const HomeEntry({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.kind,
    required this.at,
    required this.review,
    this.photoUrl,
    this.bienId,
    this.etat,
    this.statut,
    this.categorieId,
    this.categorieLabel,
    this.siteId,
    this.siteLabel,
    this.zoneId,
    this.zoneLabel,
    this.emplacementId,
    this.emplacementLabel,
    this.dateAcquisition,
    this.valeurAcquisition,
    this.version,
    this.commentaire,
  });

  final String id;
  final String title;
  final String subtitle;
  final String kind;
  final DateTime at;
  final bool review;
  final String? photoUrl;
  final String? bienId;
  final String? etat;
  final String? statut;
  final String? categorieId;
  final String? categorieLabel;
  final String? siteId;
  final String? siteLabel;
  final String? zoneId;
  final String? zoneLabel;
  final String? emplacementId;
  final String? emplacementLabel;
  final String? dateAcquisition;
  final num? valeurAcquisition;
  final int? version;
  final String? commentaire;
}

class AccountProfile {
  const AccountProfile({
    required this.id,
    required this.prenom,
    required this.nom,
    required this.email,
    required this.actif,
    this.matricule,
    this.telephone,
    this.derniereConnexion,
    this.roles = const [],
    this.sites = const [],
    this.tousLesSites = false,
  });

  final String id;
  final String prenom;
  final String nom;
  final String email;
  final bool actif;
  final String? matricule;
  final String? telephone;
  final DateTime? derniereConnexion;
  final List<String> roles;
  final List<String> sites;
  final bool tousLesSites;

  String get displayName => '$prenom $nom'.trim();

  String get initials {
    final first = prenom.trim().isEmpty ? '' : prenom.trim()[0];
    final last = nom.trim().isEmpty ? '' : nom.trim()[0];
    final letters = '$first$last'.toUpperCase();
    return letters.isEmpty ? '?' : letters;
  }

  factory AccountProfile.fromJson(Map<String, dynamic> json) {
    final access = json['sitesAccessibles'];
    final accessMap = access is Map ? access : const {};
    return AccountProfile(
      id: json['id'] as String,
      prenom: json['prenom'] as String? ?? '',
      nom: json['nom'] as String? ?? '',
      email: json['email'] as String? ?? '',
      actif: json['actif'] == true,
      matricule: _optionalText(json['matricule']),
      telephone: _optionalText(json['telephone']),
      derniereConnexion: DateTime.tryParse(
        json['derniereConnexion']?.toString() ?? '',
      ),
      roles: _labels(json['roles'], 'libelle'),
      sites: _labels(accessMap['sites'], 'nom'),
      tousLesSites: accessMap['tous'] == true,
    );
  }
}

String? _optionalText(Object? value) {
  final text = value?.toString().trim() ?? '';
  return text.isEmpty ? null : text;
}

List<String> _labels(Object? value, String key) {
  if (value is! List) return const [];
  return [
    for (final item in value)
      if (item is Map &&
          item[key] is String &&
          (item[key] as String).isNotEmpty)
        item[key] as String,
  ];
}
