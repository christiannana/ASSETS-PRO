import 'package:flutter/foundation.dart';

import '../domain/inventoried_asset.dart';
import 'inventory_repository.dart';

class InventoryStore extends ChangeNotifier {
  InventoryStore(this._repository);

  final InventoryRepository _repository;
  List<InventoriedAsset> _items = const [];
  var _ready = false;
  String? _error;

  List<InventoriedAsset> get items => _items;
  bool get ready => _ready;
  String? get error => _error;

  InventoryStats stats({DateTime? now}) => InventoryStats.from(_items, now: now);

  InventoriedAsset? findByBarcode(String code) {
    final normalized = code.trim();
    for (final item in _items) {
      if (item.codeBarre == normalized) return item;
    }
    return null;
  }

  List<InventoriedAsset> get toReview {
    return _items
        .where((item) => item.etat == 'DEFECTUEUX' || item.etat == 'HORS_SERVICE')
        .toList();
  }

  Future<void> load() async {
    try {
      _items = await _repository.all();
      _error = null;
    } catch (error) {
      _error = 'La base locale est indisponible.';
      _items = const [];
    }
    _ready = true;
    notifyListeners();
  }

  Future<void> save(InventoriedAsset asset) async {
    await _repository.upsert(asset);
    await load();
  }
}
