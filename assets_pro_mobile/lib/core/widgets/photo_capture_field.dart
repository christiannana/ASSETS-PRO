import 'dart:io';

import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import 'form/form_section.dart';

/// Required camera shot. The parent opens the camera, the crop step, then compression.
class PhotoCaptureField extends StatelessWidget {
  const PhotoCaptureField({
    required this.path,
    required this.onCapture,
    this.networkUrl,
    this.onRecrop,
    this.busy = false,
    this.errorText,
    super.key,
  });

  final String? path;
  final String? networkUrl;
  final VoidCallback onCapture;
  final VoidCallback? onRecrop;
  final bool busy;
  final String? errorText;

  static const _height = 220.0;

  @override
  Widget build(BuildContext context) {
    final localPhoto = path != null && path!.isNotEmpty;
    final remotePhoto = networkUrl != null && networkUrl!.isNotEmpty;
    final hasPhoto = localPhoto || remotePhoto;
    return FormCardSurface(
      errored: errorText != null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SectionHeader(
            title: 'Photo',
            subtitle: 'Recadrée puis compressée avant l’envoi.',
          ),
          const SizedBox(height: 16),
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              height: _height,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (localPhoto)
                    Image.file(File(path!), fit: BoxFit.cover)
                  else if (remotePhoto)
                    Image.network(
                      networkUrl!,
                      fit: BoxFit.cover,
                      errorBuilder: (context, error, stackTrace) =>
                          const _Placeholder(busy: false),
                    )
                  else
                    _Placeholder(busy: busy),
                  if (hasPhoto && busy)
                    const ColoredBox(
                      color: Color(0x9915273C),
                      child: Center(
                        child: CircularProgressIndicator(color: Colors.white),
                      ),
                    ),
                ],
              ),
            ),
          ),
          if (errorText != null) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                const Icon(
                  Icons.error_outline,
                  size: 18,
                  color: AppColors.danger,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    errorText!,
                    style: const TextStyle(
                      color: AppColors.danger,
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 14),
          if (hasPhoto)
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    key: const Key('take-photo'),
                    onPressed: busy ? null : onCapture,
                    style: _outlined,
                    icon: const Icon(Icons.replay),
                    label: Text(localPhoto ? 'Reprendre' : 'Remplacer'),
                  ),
                ),
                if (onRecrop != null) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton.icon(
                      key: const Key('recrop-photo'),
                      onPressed: busy ? null : onRecrop,
                      style: _outlined,
                      icon: const Icon(Icons.crop),
                      label: const Text('Recadrer'),
                    ),
                  ),
                ],
              ],
            )
          else
            FilledButton.icon(
              key: const Key('take-photo'),
              onPressed: busy ? null : onCapture,
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(50),
                backgroundColor: AppColors.secondary500,
                foregroundColor: AppColors.primary900,
                disabledBackgroundColor: AppColors.secondary100,
                disabledForegroundColor: AppColors.secondary700,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              icon: const Icon(Icons.photo_camera),
              label: const Text('Prendre la photo'),
            ),
        ],
      ),
    );
  }

  static final _outlined = OutlinedButton.styleFrom(
    minimumSize: const Size.fromHeight(50),
    foregroundColor: AppColors.primary500,
    side: const BorderSide(color: AppColors.primary500, width: 1.4),
    textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
  );
}

class _Placeholder extends StatelessWidget {
  const _Placeholder({required this.busy});

  final bool busy;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: AppColors.primary50,
      child: Center(
        child: busy
            ? const CircularProgressIndicator(color: AppColors.primary500)
            : const Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.add_a_photo_outlined,
                    size: 44,
                    color: AppColors.primary500,
                  ),
                  SizedBox(height: 10),
                  Text(
                    'Aucune photo',
                    style: TextStyle(
                      color: AppColors.primary800,
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
