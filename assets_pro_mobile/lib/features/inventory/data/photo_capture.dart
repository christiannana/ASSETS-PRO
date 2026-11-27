import 'dart:io';

import 'package:image_picker/image_picker.dart';
import 'package:path/path.dart' as path;
import 'package:path_provider/path_provider.dart';

/// Opens the camera and stores a durable copy of the picture.
/// Returns null when the agent cancels.
Future<String?> takeInventoryPhoto() async {
  final shot = await ImagePicker().pickImage(
    source: ImageSource.camera,
    preferredCameraDevice: CameraDevice.rear,
    imageQuality: 82,
    maxWidth: 1600,
  );
  if (shot == null) return null;
  final directory = await getApplicationDocumentsDirectory();
  final folder = Directory(path.join(directory.path, 'inventory_photos'));
  await folder.create(recursive: true);
  final destination = File(
    path.join(folder.path, '${DateTime.now().microsecondsSinceEpoch}.jpg'),
  );
  await File(shot.path).copy(destination.path);
  return destination.path;
}

void deletePhotoFile(String path) {
  try {
    final file = File(path);
    if (file.existsSync()) file.deleteSync();
  } catch (_) {
    // A missing picture must not block the inventory form.
  }
}
