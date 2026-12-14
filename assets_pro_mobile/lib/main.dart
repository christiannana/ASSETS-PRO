import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'app/assets_pro_app.dart';
import 'core/api/api_client.dart';
import 'core/app_scope.dart';
import 'core/routing/app_routes.dart';
import 'core/session/session_controller.dart';
import 'core/session/session_scope.dart';
import 'core/theme/app_colors.dart';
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
  const AssetsProRoot({this.api, this.scanBarcode, super.key});

  /// Injected in tests. The application builds its own client when this is omitted.
  final ApiClient? api;

  final Future<String?> Function(BuildContext context)? scanBarcode;

  @override
  State<AssetsProRoot> createState() => _AssetsProRootState();
}

class _AssetsProRootState extends State<AssetsProRoot> {
  final _session = SessionController();
  late final ApiClient _api;
  var _ready = false;

  @override
  void initState() {
    super.initState();
    _api = widget.api ?? ApiClient();
    _restore();
  }

  Future<void> _restore() async {
    final session = await _api.restore();
    if (!mounted) return;
    if (session != null) _session.adopt(session);
    setState(() => _ready = true);
  }

  @override
  void dispose() {
    _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SessionScope(
      controller: _session,
      child: AppScope(
        api: _api,
        scanBarcode: widget.scanBarcode ?? scanWithCamera,
        child: _ready
            ? AssetsProApp(
                initialRoute: _session.isSignedIn
                    ? AppRoutes.menu
                    : AppRoutes.login,
              )
            : const ColoredBox(color: AppColors.surfacePage),
      ),
    );
  }
}
