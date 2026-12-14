import 'package:dio/dio.dart';

enum ApiFailureKind { timeout, network, unauthorized, rejected, unavailable }

class ApiException implements Exception {
  const ApiException({
    required this.title,
    required this.message,
    this.kind = ApiFailureKind.rejected,
    this.statusCode,
    this.code,
  });

  final String title;
  final String message;
  final ApiFailureKind kind;
  final int? statusCode;

  /// Stable server code, such as `BIEN_DEJA_INVENTORIE`.
  final String? code;

  static const unexpected = ApiException(
    title: 'Une erreur est survenue',
    message: 'L’opération n’a pas abouti. Réessayez dans un instant.',
  );

  static const sessionExpired = ApiException(
    title: 'Session expirée',
    message: 'Reconnectez-vous pour continuer.',
    kind: ApiFailureKind.unauthorized,
    statusCode: 401,
  );

  @override
  String toString() => message;
}

ApiException failureFromStatus(int status, Object? body, {String? path}) {
  final server = _serverMessage(body);
  final code = _serverCode(body);
  final login = path != null && path.contains('/auth/login');
  if (status == 401) {
    return ApiException(
      title: login ? 'Connexion refusée' : 'Session expirée',
      message:
          server ??
          (login
              ? 'Identifiant ou mot de passe incorrect.'
              : 'Reconnectez-vous pour continuer.'),
      kind: ApiFailureKind.unauthorized,
      statusCode: status,
      code: code,
    );
  }
  if (status == 403) {
    return ApiException(
      title: 'Action non autorisée',
      message:
          server ??
          'Vous n’avez pas l’autorisation d’effectuer cette opération.',
      kind: ApiFailureKind.unauthorized,
      statusCode: status,
      code: code,
    );
  }
  if (status == 404) {
    return ApiException(
      title: 'Introuvable',
      message: server ?? 'La ressource demandée est introuvable.',
      kind: ApiFailureKind.rejected,
      statusCode: status,
      code: code,
    );
  }
  if (status == 408 || status == 504) {
    return ApiException(
      title: 'Délai dépassé',
      message:
          server ??
          'L’API n’a pas répondu dans le délai imparti. Vérifiez le réseau, puis réessayez.',
      kind: ApiFailureKind.timeout,
      statusCode: status,
      code: code,
    );
  }
  if (status == 413) {
    return ApiException(
      title: 'Fichier trop volumineux',
      message: server ?? 'La photo dépasse la taille acceptée par le serveur.',
      kind: ApiFailureKind.rejected,
      statusCode: status,
      code: code,
    );
  }
  if (status >= 500) {
    return ApiException(
      title: 'Service indisponible',
      message: server ?? 'Le serveur n’a pas pu traiter l’opération.',
      kind: ApiFailureKind.unavailable,
      statusCode: status,
      code: code,
    );
  }
  return ApiException(
    title: 'Opération refusée',
    message: server ?? 'Le serveur a refusé l’opération.',
    kind: ApiFailureKind.rejected,
    statusCode: status,
    code: code,
  );
}

ApiException failureFromDio(DioException error) {
  switch (error.type) {
    case DioExceptionType.connectionTimeout:
    case DioExceptionType.sendTimeout:
    case DioExceptionType.receiveTimeout:
    case DioExceptionType.transformTimeout:
      return const ApiException(
        title: 'Délai dépassé',
        message:
            'L’API n’a pas répondu dans le délai imparti. Vérifiez le réseau, puis réessayez.',
        kind: ApiFailureKind.timeout,
      );
    case DioExceptionType.badCertificate:
      return const ApiException(
        title: 'Connexion non sécurisée',
        message: 'Le certificat du serveur n’a pas pu être vérifié.',
        kind: ApiFailureKind.network,
      );
    case DioExceptionType.cancel:
      return const ApiException(
        title: 'Requête interrompue',
        message: 'L’opération a été annulée avant la réponse du serveur.',
        kind: ApiFailureKind.network,
      );
    case DioExceptionType.badResponse:
      final response = error.response;
      if (response != null) {
        return failureFromStatus(
          response.statusCode ?? 0,
          response.data,
          path: error.requestOptions.path,
        );
      }
      return ApiException.unexpected;
    case DioExceptionType.connectionError:
    case DioExceptionType.unknown:
      return const ApiException(
        title: 'Serveur injoignable',
        message:
            'La liaison avec l’API a échoué. Le téléphone doit être sur le même réseau que le serveur.',
        kind: ApiFailureKind.network,
      );
  }
}

String? _serverCode(Object? body) {
  if (body is! Map) return null;
  final details = body['details'];
  if (details is! Map) return null;
  final code = details['code'];
  if (code is! String || code.trim().isEmpty) return null;
  return code.trim();
}

String? _serverMessage(Object? body) {
  if (body is! Map) return null;
  final message = body['message'];
  if (message is String && message.trim().isNotEmpty) return message.trim();
  if (message is List && message.isNotEmpty) {
    return message.map((item) => item.toString()).join('\n');
  }
  return null;
}
