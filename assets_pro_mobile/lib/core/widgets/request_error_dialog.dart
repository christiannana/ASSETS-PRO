import 'package:flutter/material.dart';

import '../api/api_exception.dart';
import '../theme/app_colors.dart';

Future<void> presentRequestError(BuildContext context, Object error) {
  final failure = error is ApiException ? error : ApiException.unexpected;
  return showDialog<void>(
    context: context,
    barrierDismissible: true,
    builder: (context) => RequestErrorDialog(error: failure),
  );
}

class RequestErrorDialog extends StatelessWidget {
  const RequestErrorDialog({required this.error, super.key});

  final ApiException error;

  @override
  Widget build(BuildContext context) {
    final tone = _tone(error.kind);
    final textTheme = Theme.of(context).textTheme;

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: tone.wash,
                    shape: BoxShape.circle,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Icon(tone.icon, color: tone.foreground, size: 28),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                error.title,
                textAlign: TextAlign.center,
                style: textTheme.titleLarge?.copyWith(
                  color: AppColors.primary900,
                  fontWeight: FontWeight.w700,
                  height: 1.25,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                error.message,
                textAlign: TextAlign.center,
                style: textTheme.bodyMedium?.copyWith(
                  color: AppColors.ink,
                  fontSize: 13,
                  height: 1.2,
                ),
              ),
              if (error.statusCode != null) ...[
                const SizedBox(height: 14),
                Center(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: AppColors.surfacePage,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      child: Text(
                        'HTTP ${error.statusCode}',
                        style: textTheme.bodyMedium?.copyWith(
                          color: AppColors.inkMuted,
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 22),
              OutlinedButton(
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(38),
                  shape: const RoundedRectangleBorder(
                    borderRadius: BorderRadius.all(Radius.circular(24)),
                  ),
                  side: BorderSide(color: AppColors.primary200, width:  1),
                  backgroundColor: AppColors.primary50,
                ),
                onPressed: () => Navigator.of(context).pop(),
                child: const Text('Fermer'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ErrorTone {
  const _ErrorTone({
    required this.icon,
    required this.wash,
    required this.foreground,
  });

  final IconData icon;
  final Color wash;
  final Color foreground;
}

_ErrorTone _tone(ApiFailureKind kind) {
  switch (kind) {
    case ApiFailureKind.timeout:
      return const _ErrorTone(
        icon: Icons.schedule,
        wash: AppColors.secondary50,
        foreground: AppColors.warning,
      );
    case ApiFailureKind.network:
      return const _ErrorTone(
        icon: Icons.wifi_off_rounded,
        wash: AppColors.secondary50,
        foreground: AppColors.warning,
      );
    case ApiFailureKind.unauthorized:
      return const _ErrorTone(
        icon: Icons.lock_outline,
        wash: AppColors.primary50,
        foreground: AppColors.primary500,
      );
    case ApiFailureKind.unavailable:
      return const _ErrorTone(
        icon: Icons.cloud_off_outlined,
        wash: Color(0xFFFDF2F4),
        foreground: AppColors.danger,
      );
    case ApiFailureKind.rejected:
      return const _ErrorTone(
        icon: Icons.error_outline,
        wash: Color(0xFFFDF2F4),
        foreground: AppColors.danger,
      );
  }
}
