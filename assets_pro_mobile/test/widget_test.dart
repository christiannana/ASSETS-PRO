import 'dart:convert';

import 'package:assets_pro_mobile/core/api/api_client.dart';
import 'package:assets_pro_mobile/features/inventory/domain/formats.dart';
import 'package:assets_pro_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  ApiClient fakeApi() {
    return ApiClient(
      httpClient: MockClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/auth/login') || path.endsWith('/auth/refresh')) {
          return http.Response(
            jsonEncode({'accessToken': 'access', 'refreshToken': 'refresh'}),
            200,
          );
        }
        if (path.endsWith('/auth/me')) {
          return http.Response(
            jsonEncode({
              'id': 'u1',
              'prenom': 'Christian',
              'nom': 'Nana',
              'matricule': 'christian',
            }),
            200,
          );
        }
        if (path.endsWith('/auth/logout')) {
          return http.Response('{}', 200);
        }
        return http.Response(jsonEncode({'data': []}), 200);
      }),
    );
  }

  Future<void> signIn(WidgetTester tester) async {
    await tester.enterText(find.byKey(const Key('login-username')), 'christian');
    await tester.enterText(find.byKey(const Key('login-password')), 'assetsPro2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
  }

  testWidgets('la connexion refuse un formulaire vide', (tester) async {
    await tester.pumpWidget(AssetsProRoot(api: fakeApi()));

    expect(find.text('ASSETS PRO'), findsOneWidget);
    expect(find.bySemanticsLabel('Logo ASSETS PRO'), findsOneWidget);

    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pump();

    expect(find.text('Saisissez votre identifiant.'), findsOneWidget);
    expect(find.text('Saisissez votre mot de passe.'), findsOneWidget);
    expect(find.text('Nouveau Scan'), findsNothing);
  });

  testWidgets('le bouton flottant propose de créer un bien ou de scanner', (tester) async {
    await tester.pumpWidget(AssetsProRoot(api: fakeApi()));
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

    final navigator = tester.state<NavigatorState>(find.byType(Navigator).first);
    navigator.pop();
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('app-bar-more')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Se déconnecter'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Se déconnecter'));
    await tester.pumpAndSettle();

    expect(find.text('Connexion'), findsOneWidget);
  });

  test('le montant vide vaut zéro et un montant invalide est refusé', () {
    expect(normalizeMoney(''), '0.00');
    expect(normalizeMoney('1 250,5'), '1250.50');
    expect(normalizeMoney('12.3'), '12.30');
    expect(normalizeMoney('abc'), isNull);
  });
}
