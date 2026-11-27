import '../domain/inventoried_asset.dart';

abstract class InventoryRepository {
  Future<List<InventoriedAsset>> all();

  Future<void> upsert(InventoriedAsset asset);
}

class MemoryInventoryRepository implements InventoryRepository {
  final List<InventoriedAsset> _items = [];

  @override
  Future<List<InventoriedAsset>> all() async {
    final copy = [..._items];
    copy.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return copy;
  }

  @override
  Future<void> upsert(InventoriedAsset asset) async {
    _items.removeWhere((item) => item.id == asset.id || item.codeBarre == asset.codeBarre);
    _items.add(asset);
  }
}
