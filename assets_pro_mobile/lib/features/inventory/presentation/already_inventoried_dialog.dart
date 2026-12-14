import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../domain/formats.dart';

const alreadyInventoriedCode = 'BIEN_DEJA_INVENTORIE';

bool isAlreadyInventoried(Object error) {
  return error is ApiException && error.code == alreadyInventoriedCode;
}

/// Notice that blocks a second inventory. Returns when the user dismisses it.
Future<void> notifyAlreadyInventoried(
  BuildContext context, {
  required String designation,
  required String code,
  DateTime? at,
  String? author,
}) {
  return showDialog<void>(
    context: context,
    // barrierDismissible: false,
    builder: (context) => _AlreadyInventoriedDialog(
      designation: designation,
      code: code,
      at: at,
      author: author,
    ),
  );
}

class _AlreadyInventoriedDialog extends StatelessWidget {
  const _AlreadyInventoriedDialog({
    required this.designation,
    required this.code,
    required this.at,
    required this.author,
  });

  final String designation;
  final String code;
  final DateTime? at;
  final String? author;

  @override
  Widget build(BuildContext context) {
    final when = at == null ? null : formatTimestamp(at!);
    final who = author?.trim();
    final trace = [
      if (when != null) 'Relevé le $when',
      if (who != null && who.isNotEmpty) 'par $who',
    ].join(' ');

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 36, vertical: 24),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 320),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const DecoratedBox(
                decoration: BoxDecoration(
                  color: AppColors.secondary50,
                  shape: BoxShape.circle,
                ),
                child: SizedBox(
                  width: 52,
                  height: 52,
                  child: Icon(
                    Icons.inventory_2_outlined,
                    size: 26,
                    color: AppColors.secondary700,
                  ),
                ),
              ),
              const SizedBox(height: 14),
              const Text(
                'Déjà inventorié',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.primary900,
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  height: 1.2,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                designation,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: AppColors.ink,
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  height: 1.3,
                ),
              ),
              const SizedBox(height: 8),
              DecoratedBox(
                decoration: BoxDecoration(
                  color: AppColors.secondary50,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.secondary100),
                ),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  child: Text(
                    code,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.primary900,
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.2,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                'Ce bien a déjà un constat. Un second inventaire n’est pas possible.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.inkMuted,
                  fontSize: 13,
                  height: 1.4,
                ),
              ),
              if (trace.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(
                  trace,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: AppColors.primary800,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    height: 1.35,
                  ),
                ),
              ],
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () => Navigator.of(context).pop(),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(44),
                    backgroundColor: AppColors.secondary500,
                    foregroundColor: AppColors.primary900,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: const Text(
                    'Compris',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
