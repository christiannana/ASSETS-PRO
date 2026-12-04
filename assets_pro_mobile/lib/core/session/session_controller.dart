import 'package:flutter/foundation.dart';

import '../api/api_models.dart';

/// Session of the signed-in agent. The refresh token itself lives in [ApiClient].
class SessionController extends ChangeNotifier {
  AuthSession? _session;

  bool get isSignedIn => _session != null;

  String? get displayName => _session?.displayName;

  String? get userId => _session?.userId;

  void adopt(AuthSession session) {
    _session = session;
    notifyListeners();
  }

  void signOut() {
    if (_session == null) return;
    _session = null;
    notifyListeners();
  }
}
