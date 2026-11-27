import 'package:flutter/material.dart';

import '../../features/auth/presentation/login_page.dart';
import '../../features/home/presentation/main_menu_page.dart';

abstract final class AppRoutes {
  static const login = '/connexion';
  static const menu = '/menu';

  static Route<void> onGenerate(RouteSettings settings) {
    final page = switch (settings.name) {
      AppRoutes.menu => const MainMenuPage(),
      _ => const LoginPage(),
    };
    return MaterialPageRoute<void>(settings: settings, builder: (_) => page);
  }
}
