import 'package:flutter/widgets.dart';

import '../features/inventory/data/inventory_store.dart';

class AppScope extends InheritedWidget {
  const AppScope({
    required this.store,
    required this.scanBarcode,
    required this.takePhoto,
    required super.child,
    super.key,
  });

  final InventoryStore store;
  final Future<String?> Function(BuildContext context) scanBarcode;
  final Future<String?> Function() takePhoto;

  static AppScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope is missing above this widget.');
    return scope!;
  }

  @override
  bool updateShouldNotify(AppScope oldWidget) {
    return store != oldWidget.store ||
        scanBarcode != oldWidget.scanBarcode ||
        takePhoto != oldWidget.takePhoto;
  }
}
