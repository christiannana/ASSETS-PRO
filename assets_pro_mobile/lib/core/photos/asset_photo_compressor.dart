import 'dart:math' as math;
import 'dart:typed_data';

import 'package:image/image.dart' as img;

/// Longest side kept on the photo sent to the server.
const assetPhotoMaxSide = 1600;

/// JPEG quality after cropping. High enough for a label or a serial number.
const assetPhotoJpegQuality = 80;

class AssetPhotoException implements Exception {
  const AssetPhotoException(this.message);

  final String message;
}

/// Decodes [bytes], applies the camera orientation, and writes a JPEG whose
/// longest side is at most [maxSide].
Uint8List compressAssetPhoto(
  Uint8List bytes, {
  int maxSide = assetPhotoMaxSide,
  int quality = assetPhotoJpegQuality,
}) {
  final decoded = img.decodeImage(bytes);
  if (decoded == null) {
    throw const AssetPhotoException(
      'La photo n’a pas pu être lue. Reprenez-la.',
    );
  }
  final oriented = img.bakeOrientation(decoded);
  final longest = math.max(oriented.width, oriented.height);
  final scaled = longest <= maxSide
      ? oriented
      : img.copyResize(
          oriented,
          width: oriented.width >= oriented.height ? maxSide : null,
          height: oriented.height > oriented.width ? maxSide : null,
          interpolation: img.Interpolation.linear,
        );
  return Uint8List.fromList(
    img.encodeJpg(scaled, quality: quality.clamp(1, 100)),
  );
}
