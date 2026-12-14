import 'package:flutter/material.dart';

import '../../../core/api/api_models.dart';
import '../../../core/theme/app_colors.dart';

const assetConditions = [
  NamedRef(id: 'BON', label: 'Bon état'),
  NamedRef(id: 'DEFECTUEUX', label: 'Défectueux'),
  NamedRef(id: 'HORS_SERVICE', label: 'Hors service'),
];

const assetStatuses = [
  NamedRef(id: 'EN_STOCK', label: 'En stock'),
  NamedRef(id: 'EN_SERVICE', label: 'En service'),
];

Color conditionColor(String id) {
  switch (canonicalCondition(id)) {
    case 'DEFECTUEUX':
      return AppColors.danger;
    case 'HORS_SERVICE':
      return AppColors.warning;
    default:
      return AppColors.success;
  }
}

/// Older records may still say neuf or usagé. They count as good condition.
String canonicalCondition(String? id) {
  if (id == 'DEFECTUEUX' || id == 'HORS_SERVICE') return id!;
  return 'BON';
}

String conditionLabel(String id) {
  final canonical = canonicalCondition(id);
  for (final condition in assetConditions) {
    if (condition.id == canonical) return condition.label;
  }
  return canonical;
}

/// Coloured dot that goes with a condition in the popup and in the field.
Widget? conditionLeading(NamedRef option) {
  return Container(
    width: 14,
    height: 14,
    decoration: BoxDecoration(
      color: conditionColor(option.id),
      shape: BoxShape.circle,
    ),
  );
}
