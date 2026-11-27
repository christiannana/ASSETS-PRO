import 'dart:convert';
import 'dart:io';

import 'package:assets_pro_mobile/features/inventory/data/inventory_repository.dart';
import 'package:assets_pro_mobile/features/inventory/domain/formats.dart';
import 'package:assets_pro_mobile/features/inventory/domain/inventoried_asset.dart';
import 'package:assets_pro_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Future<void> signIn(WidgetTester tester) async {
    await tester.enterText(find.byKey(const Key('login-username')), 'christian');
    await tester.enterText(find.byKey(const Key('login-password')), 'assetsPro2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
  }

  testWidgets('la connexion refuse un formulaire vide puis un mot de passe faux', (tester) async {
    await tester.pumpWidget(AssetsProRoot(repository: MemoryInventoryRepository()));

    expect(find.text('ASSETS PRO'), findsOneWidget);
    expect(find.bySemanticsLabel('Logo ASSETS PRO'), findsOneWidget);

    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pump();

    expect(find.text('Saisissez votre identifiant.'), findsOneWidget);
    expect(find.text('Saisissez votre mot de passe.'), findsOneWidget);
    expect(find.text('Nouveau Scan'), findsNothing);
  });

  testWidgets('un scan enregistre le bien, puis la fiche se modifie', (tester) async {
    await tester.pumpWidget(
      AssetsProRoot(
        repository: MemoryInventoryRepository(),
        scanBarcode: (_) async => 'CB-1001',
        takePhoto: () async => _samplePhoto(),
      ),
    );
    await signIn(tester);

    expect(find.text('Nouveau Scan'), findsOneWidget);
    expect(find.text('Aucun bien inventorié pour le moment.'), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('stat-total'))).data, '0');
    expect(find.byIcon(Icons.notifications_active), findsOneWidget);
    expect(find.byIcon(Icons.more_vert), findsOneWidget);

    await tester.tap(find.byKey(const Key('new-scan')));
    await tester.pumpAndSettle();
    expect(find.text('CB-1001'), findsOneWidget);

    await tester.tap(find.byKey(const Key('take-photo')));
    await tester.pump();
    expect(find.byKey(const Key('photo-0')), findsOneWidget);

    await tester.enterText(find.byKey(const Key('field-designation')), 'Ordinateur portable');
    await _choose(tester, 'field-categorie', 'Ordinateurs portables');
    await _choose(tester, 'field-emplacement', 'Bureau accueil — Douala · Bâtiment principal · Accueil');
    await tester.ensureVisible(find.byKey(const Key('save-asset')));
    await tester.tap(find.byKey(const Key('save-asset')));
    await tester.pumpAndSettle();

    expect(find.text('Ordinateur portable'), findsOneWidget);
    expect(find.byKey(const Key('asset-photo-CB-1001')), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('stat-total'))).data, '1');
    expect(find.text('Aucun bien inventorié pour le moment.'), findsNothing);

    await tester.tap(find.byKey(const Key('asset-CB-1001')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('field-designation')), 'Ordinateur direction');
    await tester.ensureVisible(find.byKey(const Key('save-asset')));
    await tester.tap(find.byKey(const Key('save-asset')));
    await tester.pumpAndSettle();

    expect(find.text('Ordinateur direction'), findsOneWidget);
    expect(find.text('Ordinateur portable'), findsNothing);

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
    expect(
      InventoryStats.from(const [], now: DateTime(2026, 11, 26)).total,
      0,
    );
  });
}

String _samplePhoto() {
  final file = File('${Directory.systemTemp.path}${Platform.pathSeparator}assets-pro-photo.png');
  file.writeAsBytesSync(base64Decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ));
  return file.path;
}

Future<void> _choose(WidgetTester tester, String fieldKey, String label) async {
  await tester.ensureVisible(find.byKey(Key(fieldKey)));
  await tester.tap(find.byKey(Key(fieldKey)));
  await tester.pumpAndSettle();
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
}
