import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:assets_pro_mobile/core/api/api_client.dart';
import 'package:assets_pro_mobile/core/api/api_exception.dart';
import 'package:assets_pro_mobile/features/inventory/domain/formats.dart';
import 'package:assets_pro_mobile/features/inventory/presentation/already_inventoried_dialog.dart';
import 'package:assets_pro_mobile/main.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  ApiClient fakeApi({
    int loginStatus = 200,
    Object? loginBody,
    Future<void>? loginGate,
  }) {
    final dio = Dio(
      BaseOptions(
        baseUrl: 'http://test.local/api/v1',
        responseType: ResponseType.json,
        validateStatus: (status) => status != null,
      ),
    );
    dio.httpClientAdapter = _FakeAdapter(
      loginStatus: loginStatus,
      loginBody: loginBody,
      loginGate: loginGate,
    );
    return ApiClient(dio: dio);
  }

  Future<void> openApp(WidgetTester tester, Widget app) async {
    await tester.pumpWidget(app);
    await tester.pumpAndSettle();
  }

  Future<void> signIn(WidgetTester tester) async {
    await tester.enterText(
      find.byKey(const Key('login-username')),
      'christian',
    );
    await tester.enterText(
      find.byKey(const Key('login-password')),
      'assetsPro2026',
    );
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
  }

  testWidgets('la connexion refuse un formulaire vide', (tester) async {
    await openApp(tester, AssetsProRoot(api: fakeApi()));

    expect(find.text('ASSETS PRO'), findsOneWidget);
    expect(find.bySemanticsLabel('Logo ASSETS PRO'), findsOneWidget);
    expect(
      find.text('© 2026 ASSETS PRO. Tous droits réservés.'),
      findsOneWidget,
    );
    expect(find.text('Version 1.0.4'), findsOneWidget);

    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pump();

    expect(find.text('Saisissez votre identifiant.'), findsOneWidget);
    expect(find.text('Saisissez votre mot de passe.'), findsOneWidget);
    expect(find.text('Nouveau Scan'), findsNothing);
  });

  testWidgets('une session enregistrée ouvre l’accueil', (tester) async {
    SharedPreferences.setMockInitialValues({'refreshToken': 'stored-refresh'});
    await openApp(tester, AssetsProRoot(api: fakeApi()));

    expect(find.text('Nouveau Scan'), findsOneWidget);
    expect(find.text('Se connecter'), findsNothing);
    expect(find.text('Bonjour, Christian Nana'), findsOneWidget);
  });

  testWidgets('une connexion refusée s’ouvre dans une fenêtre', (tester) async {
    await openApp(
      tester,
      AssetsProRoot(
        api: fakeApi(
          loginStatus: 401,
          loginBody: const {
            'message': 'Identifiant ou mot de passe incorrect.',
          },
        ),
      ),
    );
    await tester.enterText(
      find.byKey(const Key('login-username')),
      'christian',
    );
    await tester.enterText(find.byKey(const Key('login-password')), 'mauvais');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();

    expect(find.text('Connexion refusée'), findsOneWidget);
    expect(find.text('HTTP 401'), findsOneWidget);
    expect(find.text('Fermer'), findsOneWidget);
  });

  testWidgets('la connexion affiche un chargement tant que l’api répond', (
    tester,
  ) async {
    final gate = Completer<void>();
    await openApp(tester, AssetsProRoot(api: fakeApi(loginGate: gate.future)));
    await tester.enterText(
      find.byKey(const Key('login-username')),
      'christian',
    );
    await tester.enterText(
      find.byKey(const Key('login-password')),
      'assetsPro2026',
    );
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pump();
    await tester.pump();

    expect(find.byKey(const Key('login-busy')), findsOneWidget);
    expect(find.text('Connexion en cours'), findsOneWidget);
    expect(find.text('Vérification de vos identifiants.'), findsOneWidget);

    gate.complete();
    await tester.pumpAndSettle();

    expect(find.text('Nouveau Scan'), findsOneWidget);
    expect(find.byKey(const Key('login-busy')), findsNothing);
  });

  testWidgets('l’icône de notification ouvre la page des notifications', (
    tester,
  ) async {
    await openApp(tester, AssetsProRoot(api: fakeApi()));
    await signIn(tester);

    await tester.tap(find.byKey(const Key('app-bar-notifications')));
    await tester.pumpAndSettle();

    expect(find.text('Notifications'), findsOneWidget);
    expect(
      find.text(
        'Aucune notification. Les biens défectueux ou hors service apparaissent ici.',
      ),
      findsOneWidget,
    );
    expect(find.byType(BackButton), findsOneWidget);
  });

  test('un délai sans réponse devient une erreur de délai', () {
    final failure = failureFromDio(
      DioException(
        requestOptions: RequestOptions(path: '/auth/login'),
        type: DioExceptionType.receiveTimeout,
      ),
    );

    expect(failure.kind, ApiFailureKind.timeout);
    expect(failure.title, 'Délai dépassé');
  });

  testWidgets('le bouton flottant propose de créer un bien ou de scanner', (
    tester,
  ) async {
    await openApp(tester, AssetsProRoot(api: fakeApi()));
    await signIn(tester);

    expect(find.text('Nouveau Scan'), findsOneWidget);
    expect(find.text('Aucun bien inventorié pour le moment.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('new-scan')));
    await tester.pumpAndSettle();
    expect(find.text('Créer un bien'), findsOneWidget);
    expect(find.text('Scanner un code-barres'), findsOneWidget);

    await tester.tap(find.text('Créer un bien'));
    await tester.pumpAndSettle();
    expect(find.text('Désignation'), findsOneWidget);

    final navigator = tester.state<NavigatorState>(
      find.byType(Navigator).first,
    );
    navigator.pop();
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('app-bar-more')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Se déconnecter'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Se déconnecter'));
    await tester.pumpAndSettle();

    expect(find.text('Se connecter'), findsOneWidget);
  });

  test('un refus 409 conserve le code BIEN_DEJA_INVENTORIE', () {
    final failure = failureFromStatus(409, {
      'message': 'Ce bien a déjà été inventorié.',
      'details': {'code': 'BIEN_DEJA_INVENTORIE'},
    });
    expect(failure.code, alreadyInventoriedCode);
    expect(isAlreadyInventoried(failure), isTrue);
  });

  testWidgets('le scan d’un bien déjà inventorié affiche un avis bloquant', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => notifyAlreadyInventoried(
              context,
              designation: 'Chaise de banquet',
              code: 'KHB-MOB-0001',
              at: DateTime(2026, 12, 14, 10, 32),
              author: 'Christian Nana',
            ),
            child: const Text('Ouvrir'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Ouvrir'));
    await tester.pumpAndSettle();

    expect(find.text('Déjà inventorié'), findsOneWidget);
    expect(find.text('Chaise de banquet'), findsOneWidget);
    expect(find.text('KHB-MOB-0001'), findsOneWidget);
    expect(find.textContaining('Christian Nana'), findsOneWidget);
    expect(find.text('Annuler'), findsNothing);

    await tester.tap(find.text('Compris'));
    await tester.pumpAndSettle();
    expect(find.text('Déjà inventorié'), findsNothing);
  });

  test('le montant vide vaut zéro et un montant invalide est refusé', () {
    expect(normalizeMoney(''), '0.00');
    expect(normalizeMoney('1 250,5'), '1250.50');
    expect(normalizeMoney('12.3'), '12.30');
    expect(normalizeMoney('abc'), isNull);
  });
}

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter({required this.loginStatus, this.loginBody, this.loginGate});

  final int loginStatus;
  final Object? loginBody;
  final Future<void>? loginGate;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final path = options.uri.path;
    if (path.endsWith('/auth/login')) {
      await loginGate;
    }
    final int status;
    final Object body;
    if (path.endsWith('/auth/login') || path.endsWith('/auth/refresh')) {
      status = loginStatus;
      body = loginBody ?? {'accessToken': 'access', 'refreshToken': 'refresh'};
    } else if (path.endsWith('/auth/me')) {
      status = 200;
      body = {
        'id': 'u1',
        'prenom': 'Christian',
        'nom': 'Nana',
        'matricule': 'christian',
      };
    } else if (path.endsWith('/auth/logout')) {
      status = 200;
      body = <String, dynamic>{};
    } else {
      status = 200;
      body = {'data': <Object>[]};
    }
    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}
