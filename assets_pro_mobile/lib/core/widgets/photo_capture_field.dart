import 'dart:io';

import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

/// Required camera shot. The parent opens the camera, the crop step, then compression.
class PhotoCaptureField extends StatelessWidget {
  const PhotoCaptureField({
    required this.path,
    required this.onCapture,
    this.onRecrop,
    this.busy = false,
    super.key,
  });

  final String? path;
  final VoidCallback onCapture;
  final VoidCallback? onRecrop;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final hasPhoto = path != null && path!.isNotEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Photo', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 4),
        Text(
          'La photo est recadrée, puis compressée avant l’envoi.',
          style: Theme.of(
            context,
          ).textTheme.bodyMedium?.copyWith(color: AppColors.inkMuted),
        ),
        const SizedBox(height: 8),
        DecoratedBox(
          decoration: BoxDecoration(
            color: AppColors.surfaceCard,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: AppColors.line),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (hasPhoto)
                ClipRRect(
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(7),
                  ),
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      Image.file(
                        File(path!),
                        height: 220,
                        width: double.infinity,
                        fit: BoxFit.cover,
                      ),
                      if (busy)
                        const ColoredBox(
                          color: Color(0x9915273C),
                          child: SizedBox(
                            height: 220,
                            width: double.infinity,
                            child: Center(
                              child: CircularProgressIndicator(
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                )
              else
                const Padding(
                  padding: EdgeInsets.fromLTRB(16, 28, 16, 8),
                  child: Icon(
                    Icons.photo_camera_outlined,
                    color: AppColors.primary500,
                    size: 32,
                  ),
                ),
              if (!hasPhoto && busy)
                const Padding(
                  padding: EdgeInsets.only(bottom: 8),
                  child: Center(
                    child: SizedBox(
                      width: 22,
                      height: 22,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.4,
                        color: AppColors.primary500,
                      ),
                    ),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        key: const Key('take-photo'),
                        onPressed: busy ? null : onCapture,
                        icon: const Icon(Icons.photo_camera_outlined),
                        label: Text(
                          hasPhoto ? 'Reprendre' : 'Prendre la photo',
                        ),
                      ),
                    ),
                    if (hasPhoto && onRecrop != null) ...[
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          key: const Key('recrop-photo'),
                          onPressed: busy ? null : onRecrop,
                          icon: const Icon(Icons.crop),
                          label: const Text('Recadrer'),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
