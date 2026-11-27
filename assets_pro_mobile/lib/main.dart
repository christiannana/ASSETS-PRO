import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'app/assets_pro_app.dart';
import 'core/app_scope.dart';
import 'core/session/session_controller.dart';
import 'core/session/session_scope.dart';
import 'core/theme/app_colors.dart';
import 'features/inventory/data/inventory_repository.dart';
import 'features/inventory/data/inventory_store.dart';
import 'features/inventory/data/sqlite_inventory_repository.dart';
import 'features/inventory/data/photo_capture.dart';
import 'features/inventory/presentation/scan_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
      systemNavigationBarColor: AppColors.surfacePage,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );
  runApp(const AssetsProRoot());
}

class AssetsProRoot extends StatefulWidget {
  const AssetsProRoot({this.repository, this.scanBarcode, this.takePhoto, super.key});

  /// Injected in tests. The application uses SQLite when this is omitted.
  final InventoryRepository? repository;

  /// Injected in tests. The application opens the camera when this is omitted.
  final Future<String?> Function(BuildContext context)? scanBarcode;

  /// Injected in tests. The application opens the camera for a still photo.
  final Future<String?> Function()? takePhoto;

  @override
  State<AssetsProRoot> createState() => _AssetsProRootState();
}

class _AssetsProRootState extends State<AssetsProRoot> {
  final _session = SessionController();
  late final InventoryStore _inventory;

  @override
  void initState() {
    super.initState();
    _inventory = InventoryStore(widget.repository ?? SqliteInventoryRepository());
    _inventory.load();
  }

  @override
  void dispose() {
    _inventory.dispose();
    _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SessionScope(
      controller: _session,
      child: AppScope(
        store: _inventory,
        scanBarcode: widget.scanBarcode ?? scanWithCamera,
        takePhoto: widget.takePhoto ?? takeInventoryPhoto,
        child: const AssetsProApp(),
      ),
    );
  }
}
