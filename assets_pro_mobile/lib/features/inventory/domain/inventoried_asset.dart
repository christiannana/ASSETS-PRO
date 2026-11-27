import 'dart:convert';

import 'formats.dart';

/// Local copy of the asset fields returned by `GET /biens/:id`, limited to
/// what an inventory agent confirms on site.
class InventoriedAsset {
  const InventoriedAsset({
    required this.id,
    required this.codeBarre,
    required this.designation,
    required this.description,
    required this.categorieId,
    required this.categorieLibelle,
    required this.familleLibelle,
    required this.nature,
    required this.emplacementId,
    required this.emplacementLibelle,
    required this.siteNom,
    required this.serviceId,
    required this.serviceNom,
    required this.centreCoutId,
    required this.centreCoutNom,
    required this.fournisseurId,
    required this.fournisseurNom,
    required this.etat,
    required this.statut,
    required this.marque,
    required this.modele,
    required this.numeroSerie,
    required this.dateAcquisition,
    required this.valeurAcquisition,
    required this.devise,
    required this.scannedAt,
    required this.updatedAt,
    this.photos = const [],
  });

  final String id;
  final String codeBarre;
  final String designation;
  final String? description;
  final String categorieId;
  final String categorieLibelle;
  final String familleLibelle;
  final String nature;
  final String emplacementId;
  final String emplacementLibelle;
  final String siteNom;
  final String? serviceId;
  final String? serviceNom;
  final String? centreCoutId;
  final String? centreCoutNom;
  final String? fournisseurId;
  final String? fournisseurNom;
  final String etat;
  final String statut;
  final String? marque;
  final String? modele;
  final String? numeroSerie;
  final String dateAcquisition;
  final String valeurAcquisition;
  final String devise;
  final DateTime scannedAt;
  final DateTime updatedAt;
  final List<String> photos;

  Map<String, Object?> toRow() {
    return {
      'id': id,
      'code_barre': codeBarre,
      'designation': designation,
      'description': description,
      'categorie_id': categorieId,
      'categorie_libelle': categorieLibelle,
      'famille_libelle': familleLibelle,
      'nature': nature,
      'emplacement_id': emplacementId,
      'emplacement_libelle': emplacementLibelle,
      'site_nom': siteNom,
      'service_id': serviceId,
      'service_nom': serviceNom,
      'centre_cout_id': centreCoutId,
      'centre_cout_nom': centreCoutNom,
      'fournisseur_id': fournisseurId,
      'fournisseur_nom': fournisseurNom,
      'etat': etat,
      'statut': statut,
      'marque': marque,
      'modele': modele,
      'numero_serie': numeroSerie,
      'date_acquisition': dateAcquisition,
      'valeur_acquisition': valeurAcquisition,
      'devise': devise,
      'scanned_at': scannedAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
      'photos': jsonEncode(photos),
    };
  }

  static InventoriedAsset fromRow(Map<String, Object?> row) {
    return InventoriedAsset(
      id: row['id']! as String,
      codeBarre: row['code_barre']! as String,
      designation: row['designation']! as String,
      description: row['description'] as String?,
      categorieId: row['categorie_id']! as String,
      categorieLibelle: row['categorie_libelle']! as String,
      familleLibelle: row['famille_libelle']! as String,
      nature: row['nature']! as String,
      emplacementId: row['emplacement_id']! as String,
      emplacementLibelle: row['emplacement_libelle']! as String,
      siteNom: row['site_nom']! as String,
      serviceId: row['service_id'] as String?,
      serviceNom: row['service_nom'] as String?,
      centreCoutId: row['centre_cout_id'] as String?,
      centreCoutNom: row['centre_cout_nom'] as String?,
      fournisseurId: row['fournisseur_id'] as String?,
      fournisseurNom: row['fournisseur_nom'] as String?,
      etat: row['etat']! as String,
      statut: row['statut']! as String,
      marque: row['marque'] as String?,
      modele: row['modele'] as String?,
      numeroSerie: row['numero_serie'] as String?,
      dateAcquisition: row['date_acquisition']! as String,
      valeurAcquisition: row['valeur_acquisition']! as String,
      devise: row['devise']! as String,
      scannedAt: DateTime.parse(row['scanned_at']! as String),
      updatedAt: DateTime.parse(row['updated_at']! as String),
      photos: decodePhotos(row['photos']),
    );
  }
}

List<String> decodePhotos(Object? raw) {
  if (raw is! String || raw.isEmpty) return const [];
  try {
    final decoded = jsonDecode(raw);
    if (decoded is! List) return const [];
    final photos = <String>[];
    for (final item in decoded) {
      if (item is String && item.isNotEmpty) photos.add(item);
    }
    return photos;
  } catch (_) {
    return const [];
  }
}

class InventoryStats {
  const InventoryStats({
    required this.total,
    required this.today,
    required this.enService,
    required this.aRevoir,
  });

  final int total;
  final int today;
  final int enService;
  final int aRevoir;

  static InventoryStats from(List<InventoriedAsset> items, {DateTime? now}) {
    final today = toIsoDate(now ?? DateTime.now());
    var scannedToday = 0;
    var inService = 0;
    var review = 0;
    for (final item in items) {
      if (toIsoDate(item.scannedAt.toLocal()) == today) scannedToday++;
      if (item.statut == 'EN_SERVICE') inService++;
      if (item.etat == 'DEFECTUEUX' || item.etat == 'HORS_SERVICE') review++;
    }
    return InventoryStats(
      total: items.length,
      today: scannedToday,
      enService: inService,
      aRevoir: review,
    );
  }
}
