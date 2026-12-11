import 'dart:typed_data';

import 'package:assets_pro_mobile/core/photos/asset_photo_crop_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;

void main() {
  testWidgets('annuler le recadrage ne renvoie pas de photo', (tester) async {
    final bytes = _jpeg();
    Uint8List? result = Uint8List(0);

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) {
            return TextButton(
              onPressed: () async {
                result = await Navigator.of(context).push<Uint8List>(
                  MaterialPageRoute(
                    builder: (_) => AssetPhotoCropPage(imageBytes: bytes),
                  ),
                );
              },
              child: const Text('Ouvrir'),
            );
          },
        ),
      ),
    );

    await tester.tap(find.text('Ouvrir'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.text('Recadrer la photo'), findsOneWidget);
    expect(find.text('Libre'), findsOneWidget);
    expect(find.text('Valider'), findsOneWidget);

    await tester.tap(find.byKey(const Key('crop-cancel')));
    await tester.pumpAndSettle();

    expect(result, isNull);
    expect(find.text('Ouvrir'), findsOneWidget);
  });
}

Uint8List _jpeg() {
  final image = img.Image(width: 48, height: 32);
  img.fill(image, color: img.ColorRgb8(44, 81, 126));
  return img.encodeJpg(image, quality: 90);
}
