class ApiException implements Exception {
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

String messageFromBody(Object? body, int status) {
  if (body is Map) {
    final message = body['message'];
    if (message is String && message.trim().isNotEmpty) return message;
    if (message is List && message.isNotEmpty) return message.first.toString();
  }
  if (status == 401) return 'Identifiant ou mot de passe incorrect.';
  if (status == 404) return 'Introuvable.';
  return 'Le serveur a répondu $status.';
}
