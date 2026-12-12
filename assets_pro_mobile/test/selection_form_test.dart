import 'package:assets_pro_mobile/core/api/api_models.dart';
import 'package:assets_pro_mobile/core/widgets/form/picker_field.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const many = [
    NamedRef(id: '1', label: 'Alpha'),
    NamedRef(id: '2', label: 'Bravo'),
    NamedRef(id: '3', label: 'Charlie'),
    NamedRef(id: '4', label: 'Delta'),
    NamedRef(id: '5', label: 'Echo'),
    NamedRef(id: '6', label: 'Foxtrot'),
    NamedRef(id: '7', label: 'Golf'),
  ];

  Widget host({
    required List<NamedRef> options,
    required ValueChanged<NamedRef> onSelected,
    String? valueId,
    bool enabled = true,
  }) {
    return MaterialApp(
      home: Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(16),
          child: PickerField(
            key: const Key('picker'),
            label: 'Site',
            icon: Icons.apartment_outlined,
            options: options,
            valueId: valueId,
            enabled: enabled,
            disabledHint: 'Choisissez d’abord un parent',
            onSelected: onSelected,
          ),
        ),
      ),
    );
  }

  testWidgets('le champ ouvre une fenêtre de choix puis renvoie l’élément', (
    tester,
  ) async {
    NamedRef? picked;
    await tester.pumpWidget(
      host(options: many.take(3).toList(), onSelected: (o) => picked = o),
    );

    await tester.tap(find.byKey(const Key('picker')));
    await tester.pumpAndSettle();

    expect(find.text('Charlie'), findsOneWidget);
    expect(find.byKey(const Key('selection-search')), findsNothing);

    await tester.tap(find.byKey(const Key('option-2')));
    await tester.pumpAndSettle();

    expect(picked?.id, '2');
    expect(find.text('Charlie'), findsNothing);
  });

  testWidgets('une longue liste est filtrable par la recherche', (
    tester,
  ) async {
    await tester.pumpWidget(host(options: many, onSelected: (_) {}));

    await tester.tap(find.byKey(const Key('picker')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('selection-search')), 'gol');
    await tester.pump();

    expect(find.byKey(const Key('option-7')), findsOneWidget);
    expect(find.byKey(const Key('option-1')), findsNothing);

    await tester.enterText(find.byKey(const Key('selection-search')), 'zzz');
    await tester.pump();

    expect(find.textContaining('Aucun résultat'), findsOneWidget);
  });

  testWidgets('un champ désactivé n’ouvre rien et affiche son indication', (
    tester,
  ) async {
    await tester.pumpWidget(
      host(options: const [], enabled: false, onSelected: (_) {}),
    );

    expect(find.text('Choisissez d’abord un parent'), findsOneWidget);
    await tester.tap(find.byKey(const Key('picker')));
    await tester.pumpAndSettle();

    expect(find.byType(BottomSheet), findsNothing);
  });
}
