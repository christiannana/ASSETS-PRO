import 'package:flutter/material.dart';

import '../../../core/api/api_models.dart';
import '../../../core/theme/app_colors.dart';

const assetConditions = [
  NamedRef(id: 'NEUF', label: 'Neuf'),
  NamedRef(id: 'BON', label: 'Bon'),
  NamedRef(id: 'USAGE', label: 'Usagé'),
  NamedRef(id: 'DEFECTUEUX', label: 'Défectueux'),
  NamedRef(id: 'HORS_SERVICE', label: 'Hors service'),
];

const assetStatuses = [
  NamedRef(id: 'EN_STOCK', label: 'En stock'),
  NamedRef(id: 'EN_SERVICE', label: 'En service'),
];

Color conditionColor(String id) {
  switch (id) {
    case 'NEUF':
      return AppColors.primary500;
    case 'BON':
      return AppColors.success;
    case 'USAGE':
      return AppColors.warning;
    case 'DEFECTUEUX':
      return AppColors.danger;
    default:
      return AppColors.inkMuted;
  }
}

String conditionLabel(String id) {
  for (final condition in assetConditions) {
    if (condition.id == id) return condition.label;
  }
  return id;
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
