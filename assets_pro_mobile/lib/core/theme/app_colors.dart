import 'package:flutter/material.dart';

/// Steel blue and gold, sampled from the ASSETS PRO mark.
abstract final class AppColors {
  static const primary50 = Color(0xFFE7EEF5);
  static const primary100 = Color(0xFFD3DEEB);
  static const primary200 = Color(0xFFA0B1C5);
  static const primary500 = Color.fromARGB(255, 46, 98, 160);
  static const primary600 = Color(0xFF24456C);
  static const primary800 = Color(0xFF1B334F);
  static const primary900 = Color(0xFF15273C);

  static const secondary50 = Color(0xFFFEF6E4);
  static const secondary100 = Color(0xFFFDECC4);
  static const secondary500 = Color(0xFFF9B322);
  static const secondary700 = Color(0xFF7A4E00);

  static const surfacePage = Color(0xFFF4F7FB);
  static const surfaceCard = Color(0xFFFFFFFF);
  static const ink = Color(0xFF1B2430);
  static const inkMuted = Color(0xFF5C6B7A);

  /// Leading and trailing icons inside text fields.
  static const fieldIcon = Color(0xFF8E98A3);
  static const line = Color(0xFFE1E7EE);

  /// Field outline, about 3.4:1 against white (WCAG non-text contrast).
  static const fieldBorder = Color(0xFF7C8DA0);
  static const dangerSurface = Color(0xFFFDECEF);
  static const success = Color(0xFF0F7B4C);
  static const warning = Color(0xFFB86E00);
  static const danger = Color(0xFFC4314B);

  static const cardShadow = Color(0x0F0F172A);
}
