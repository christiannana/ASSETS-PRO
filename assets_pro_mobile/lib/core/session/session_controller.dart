import 'package:flutter/foundation.dart';

/// In-memory session. Nothing is written to disk: a shared inventory device
/// must not keep the user signed in after the process ends.
class SessionController extends ChangeNotifier {
  String? _displayName;

  bool get isSignedIn => _displayName != null;

  String? get displayName => _displayName;

  void signIn(String displayName) {
    _displayName = displayName;
    notifyListeners();
  }

  void signOut() {
    if (_displayName == null) return;
    _displayName = null;
    notifyListeners();
  }
}
