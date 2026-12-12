import 'package:flutter/material.dart';

import '../../api/api_models.dart';
import '../../theme/app_colors.dart';
import 'form_decoration.dart';
import 'selection_sheet.dart';

/// Read-only field that looks like an input and runs [onTap] (a popup, a date picker).
class TapField extends StatelessWidget {
  const TapField({
    required this.label,
    required this.icon,
    required this.onTap,
    this.valueText,
    this.leading,
    this.placeholder,
    this.trailingIcon = Icons.keyboard_arrow_down,
    this.errorText,
    this.enabled = true,
    this.loading = false,
    super.key,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final String? valueText;
  final Widget? leading;
  final String? placeholder;
  final IconData trailingIcon;
  final String? errorText;
  final bool enabled;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final hasValue = valueText != null && valueText!.isNotEmpty;
    final active = enabled && !loading;
    return Semantics(
      button: true,
      enabled: active,
      label: label,
      value: hasValue ? valueText : placeholder,
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: active ? onTap : null,
        child: InputDecorator(
          isEmpty: !hasValue,
          decoration: appFieldDecoration(
            label: label,
            icon: icon,
            hint: placeholder,
            errorText: errorText,
            enabled: active,
            suffix: loading
                ? const Padding(
                    padding: EdgeInsets.all(14),
                    child: SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2.4),
                    ),
                  )
                : Icon(trailingIcon),
          ),
          child: hasValue
              ? Row(
                  children: [
                    if (leading != null) ...[
                      leading!,
                      const SizedBox(width: 8),
                    ],
                    Expanded(
                      child: Text(
                        valueText!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: AppColors.ink,
                          fontSize: 16,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                )
              : null,
        ),
      ),
    );
  }
}

/// A field whose choices open in a popup sheet.
class PickerField extends StatelessWidget {
  const PickerField({
    required this.label,
    required this.icon,
    required this.options,
    required this.valueId,
    required this.onSelected,
    this.sheetTitle,
    this.placeholder,
    this.disabledHint,
    this.emptyHint,
    this.errorText,
    this.enabled = true,
    this.loading = false,
    this.leadingBuilder,
    super.key,
  });

  final String label;
  final IconData icon;
  final List<NamedRef> options;
  final String? valueId;
  final ValueChanged<NamedRef> onSelected;
  final String? sheetTitle;

  /// Shown while nothing is chosen.
  final String? placeholder;

  /// Shown instead of [placeholder] when [enabled] is false.
  final String? disabledHint;

  /// Shown when the field is enabled but has no choice to offer.
  final String? emptyHint;
  final String? errorText;
  final bool enabled;
  final bool loading;
  final Widget? Function(NamedRef option)? leadingBuilder;

  NamedRef? get _selected {
    for (final option in options) {
      if (option.id == valueId) return option;
    }
    return null;
  }

  Future<void> _open(BuildContext context) async {
    final picked = await showSelectionSheet(
      context,
      title: sheetTitle ?? label,
      options: options,
      selectedId: valueId,
      leadingBuilder: leadingBuilder,
      emptyMessage: emptyHint ?? 'Aucun élément disponible.',
    );
    if (picked != null) onSelected(picked);
  }

  @override
  Widget build(BuildContext context) {
    final selected = _selected;
    final String? hint;
    if (loading) {
      hint = 'Chargement…';
    } else if (!enabled) {
      hint = disabledHint ?? placeholder;
    } else if (options.isEmpty) {
      hint = emptyHint ?? placeholder;
    } else {
      hint = placeholder ?? 'Choisir';
    }
    return TapField(
      label: label,
      icon: icon,
      valueText: selected?.label,
      leading: selected == null ? null : leadingBuilder?.call(selected),
      placeholder: hint,
      errorText: errorText,
      loading: loading,
      enabled: enabled && options.isNotEmpty,
      onTap: () => _open(context),
    );
  }
}
