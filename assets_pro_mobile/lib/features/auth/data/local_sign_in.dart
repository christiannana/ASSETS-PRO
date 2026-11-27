/// Temporary sign-in gate used until the app calls `POST /api/v1/auth/login`.
/// The comparison stays on the device and never contacts a server.
abstract final class LocalSignIn {
  static const displayName = 'Christian';
  static const _password = 'assetsPro2026';

  static bool accepts(String username, String password) {
    return username.trim().toLowerCase() == displayName.toLowerCase() &&
        password.trim() == _password;
  }
}
