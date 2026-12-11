import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

import 'asset_photo_compressor.dart';
import 'asset_photo_crop_page.dart';

/// Photo ready to upload, plus the camera file used if the user crops again.
class PreparedAssetPhoto {
  const PreparedAssetPhoto({required this.path, required this.sourcePath});

  final String path;
  final String sourcePath;
}

/// Camera, then crop, then JPEG compression.
class AssetPhotoPipeline {
  AssetPhotoPipeline({ImagePicker? picker}) : _picker = picker ?? ImagePicker();

  final ImagePicker _picker;

  /// Opens the rear camera. Returns null when the user cancels the camera
  /// or the crop.
  Future<PreparedAssetPhoto?> capture(BuildContext context) async {
    final XFile shot;
    try {
      final picked = await _picker.pickImage(
        source: ImageSource.camera,
        preferredCameraDevice: CameraDevice.rear,
        maxWidth: 2560,
        maxHeight: 2560,
        imageQuality: 92,
      );
      if (picked == null) return null;
      shot = picked;
    } on PlatformException {
      throw const AssetPhotoException('L’appareil photo est indisponible.');
    }
    if (!context.mounted) return null;
    final path = await _cropAndCompress(context, shot.path);
    if (path == null) return null;
    return PreparedAssetPhoto(path: path, sourcePath: shot.path);
  }

  /// Crops an existing shot again, keeping [sourcePath] as the source.
  Future<PreparedAssetPhoto?> recrop(
    BuildContext context,
    String sourcePath,
  ) async {
    final path = await _cropAndCompress(context, sourcePath);
    if (path == null) return null;
    return PreparedAssetPhoto(path: path, sourcePath: sourcePath);
  }

  Future<String?> _cropAndCompress(
    BuildContext context,
    String sourcePath,
  ) async {
    final Uint8List source;
    try {
      source = await File(sourcePath).readAsBytes();
    } on FileSystemException {
      throw const AssetPhotoException(
        'La photo n’a pas pu être lue. Reprenez-la.',
      );
    }
    if (!context.mounted) return null;
    final cropped = await Navigator.of(context).push<Uint8List>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (context) => AssetPhotoCropPage(imageBytes: source),
      ),
    );
    if (cropped == null) return null;
    final jpeg = compressAssetPhoto(cropped);
    final file = File(
      '${Directory.systemTemp.path}${Platform.pathSeparator}assets-pro-${DateTime.now().microsecondsSinceEpoch}.jpg',
    );
    await file.writeAsBytes(jpeg, flush: true);
    return file.path;
  }
}
