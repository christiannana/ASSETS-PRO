import 'dart:typed_data';

import 'package:assets_pro_mobile/core/photos/asset_photo_compressor.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;

void main() {
  test('réduit le plus grand côté à 1600 pixels', () {
    final source = _jpeg(width: 2000, height: 1000);
    final compressed = compressAssetPhoto(source);
    final decoded = img.decodeJpg(compressed)!;

    expect(compressed[0], 0xFF);
    expect(compressed[1], 0xD8);
    expect(decoded.width, 1600);
    expect(decoded.height, 800);
    expect(compressed.length, lessThan(source.length));
  });

  test('conserve une photo déjà plus petite', () {
    final source = _jpeg(width: 400, height: 300);
    final decoded = img.decodeJpg(compressAssetPhoto(source))!;

    expect(decoded.width, 400);
    expect(decoded.height, 300);
  });

  test('refuse un fichier qui n’est pas une image', () {
    expect(
      () => compressAssetPhoto(Uint8List.fromList(const [1, 2, 3, 4])),
      throwsA(
        isA<AssetPhotoException>().having(
          (error) => error.message,
          'message',
          'La photo n’a pas pu être lue. Reprenez-la.',
        ),
      ),
    );
  });
}

Uint8List _jpeg({required int width, required int height}) {
  final image = img.Image(width: width, height: height);
  img.fill(image, color: img.ColorRgb8(44, 81, 126));
  return img.encodeJpg(image, quality: 95);
}
