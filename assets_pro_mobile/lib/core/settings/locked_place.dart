import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Emplacement chosen once and reused on every new inventory form.
class LockedPlace {
  const LockedPlace({
    required this.siteId,
    required this.siteLabel,
    required this.zoneId,
    required this.zoneLabel,
    required this.emplacementId,
    required this.emplacementLabel,
  });

  final String siteId;
  final String siteLabel;
  final String zoneId;
  final String zoneLabel;
  final String emplacementId;
  final String emplacementLabel;

  Map<String, String> toJson() => {
    'siteId': siteId,
    'siteLabel': siteLabel,
    'zoneId': zoneId,
    'zoneLabel': zoneLabel,
    'emplacementId': emplacementId,
    'emplacementLabel': emplacementLabel,
  };

  static LockedPlace? fromJson(Object? raw) {
    if (raw is! Map) return null;
    String? text(String key) {
      final value = raw[key];
      if (value is! String || value.trim().isEmpty) return null;
      return value;
    }

    final siteId = text('siteId');
    final zoneId = text('zoneId');
    final emplacementId = text('emplacementId');
    if (siteId == null || zoneId == null || emplacementId == null) return null;
    return LockedPlace(
      siteId: siteId,
      siteLabel: text('siteLabel') ?? 'Site',
      zoneId: zoneId,
      zoneLabel: text('zoneLabel') ?? 'Zone',
      emplacementId: emplacementId,
      emplacementLabel: text('emplacementLabel') ?? 'Emplacement',
    );
  }
}

class LockedPlaceStore {
  static const _key = 'lockedPlace';

  Future<LockedPlace?> read() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_key);
    if (raw == null || raw.isEmpty) return null;
    try {
      return LockedPlace.fromJson(jsonDecode(raw));
    } catch (_) {
      return null;
    }
  }

  Future<void> save(LockedPlace place) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_key, jsonEncode(place.toJson()));
  }

  Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_key);
  }
}
