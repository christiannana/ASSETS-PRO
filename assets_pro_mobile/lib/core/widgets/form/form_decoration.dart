import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';

const _fieldRadius = BorderRadius.all(Radius.circular(12));

OutlineInputBorder _border(Color color, [double width = 1.2]) =>
    OutlineInputBorder(
      borderRadius: _fieldRadius,
      borderSide: BorderSide(color: color, width: width),
    );

/// Shared look of every form field: white fill, strong outline, leading icon.
InputDecoration appFieldDecoration({
  required String label,
  IconData? icon,
  String? hint,
  String? errorText,
  Widget? suffix,
  String? suffixText,
  bool enabled = true,
}) {
  return InputDecoration(
    labelText: label,
    hintText: hint,
    errorText: errorText,
    errorMaxLines: 2,
    suffixText: suffixText,
    suffixIcon: suffix,
    prefixIcon: icon == null ? null : Icon(icon, size: 22),
    filled: true,
    fillColor: enabled ? AppColors.surfaceCard : AppColors.primary50,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
    labelStyle: const TextStyle(color: AppColors.inkMuted, fontSize: 16),
    floatingLabelStyle: const TextStyle(
      color: AppColors.primary500,
      fontWeight: FontWeight.w600,
    ),
    hintStyle: const TextStyle(color: AppColors.inkMuted),
    suffixStyle: const TextStyle(
      color: AppColors.inkMuted,
      fontWeight: FontWeight.w600,
    ),
    prefixIconColor: AppColors.primary500,
    suffixIconColor: AppColors.primary500,
    border: _border(AppColors.fieldBorder),
    enabledBorder: _border(AppColors.fieldBorder),
    disabledBorder: _border(AppColors.line),
    focusedBorder: _border(AppColors.primary500, 2),
    errorBorder: _border(AppColors.danger, 1.5),
    focusedErrorBorder: _border(AppColors.danger, 2),
  );
}
