import 'package:flutter/widgets.dart';

import 'api/api_client.dart';

class AppScope extends InheritedWidget {
  const AppScope({
    required this.api,
    required this.scanBarcode,
    required super.child,
    super.key,
  });

  final ApiClient api;
  final Future<String?> Function(BuildContext context) scanBarcode;

  static AppScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope is missing above this widget.');
    return scope!;
  }

  @override
  bool updateShouldNotify(AppScope oldWidget) {
    return api != oldWidget.api || scanBarcode != oldWidget.scanBarcode;
  }
}
