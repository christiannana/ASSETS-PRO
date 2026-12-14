import 'package:flutter/material.dart';

import '../../api/api_models.dart';
import '../../theme/app_colors.dart';

/// Lists more entries than this get a search box.
const _searchThreshold = 6;

/// Opens the choices in a popup sheet. Returns null when it is dismissed.
Future<NamedRef?> showSelectionSheet(
  BuildContext context, {
  required String title,
  required List<NamedRef> options,
  String? selectedId,
  Widget? Function(NamedRef option)? leadingBuilder,
  String emptyMessage = 'Aucun élément disponible.',
}) {
  return showModalBottomSheet<NamedRef>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    backgroundColor: AppColors.surfaceCard,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _SelectionSheet(
      title: title,
      options: options,
      selectedId: selectedId,
      leadingBuilder: leadingBuilder,
      emptyMessage: emptyMessage,
    ),
  );
}

class _SelectionSheet extends StatefulWidget {
  const _SelectionSheet({
    required this.title,
    required this.options,
    required this.selectedId,
    required this.leadingBuilder,
    required this.emptyMessage,
  });

  final String title;
  final List<NamedRef> options;
  final String? selectedId;
  final Widget? Function(NamedRef option)? leadingBuilder;
  final String emptyMessage;

  @override
  State<_SelectionSheet> createState() => _SelectionSheetState();
}

class _SelectionSheetState extends State<_SelectionSheet> {
  var _query = '';

  bool get _coded => widget.options.any((option) => option.code != null);

  bool get _searchable =>
      widget.options.length > _searchThreshold ||
      (_coded && widget.options.length > 4);

  bool _matches(NamedRef option, String needle) {
    final fields = [option.label, option.code ?? '', option.title ?? ''];
    return fields.any((field) => field.toLowerCase().contains(needle));
  }

  @override
  Widget build(BuildContext context) {
    final needle = _query.trim().toLowerCase();
    final visible = needle.isEmpty
        ? widget.options
        : [
            for (final option in widget.options)
              if (_matches(option, needle)) option,
          ];
    final media = MediaQuery.of(context);
    return Padding(
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: media.size.height * 0.75),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 8, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.title,
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(
                                color: AppColors.primary900,
                                fontWeight: FontWeight.w800,
                              ),
                        ),
                        if (_coded)
                          Text(
                            _countCaption(widget.title, visible.length),
                            style: const TextStyle(
                              color: AppColors.inkMuted,
                              fontSize: 13,
                            ),
                          ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Fermer',
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close, color: AppColors.ink),
                  ),
                ],
              ),
            ),
            if (_searchable)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: TextField(
                  key: const Key('selection-search'),
                  onChanged: (value) => setState(() => _query = value),
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: _coded ? 'Code ou nom' : 'Rechercher',
                    prefixIcon: const Icon(
                      Icons.search,
                      color: AppColors.fieldIcon,
                    ),
                    prefixIconColor: AppColors.fieldIcon,
                    filled: true,
                    fillColor: AppColors.surfacePage,
                    contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: const BorderSide(
                        color: AppColors.fieldBorder,
                      ),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: const BorderSide(
                        color: AppColors.fieldBorder,
                      ),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: const BorderSide(
                        color: AppColors.primary500,
                        width: 2,
                      ),
                    ),
                  ),
                ),
              ),
            const Divider(height: 1, color: AppColors.line),
            if (visible.isEmpty)
              Padding(
                padding: const EdgeInsets.all(32),
                child: Text(
                  widget.options.isEmpty
                      ? widget.emptyMessage
                      : 'Aucun résultat pour « ${_query.trim()} ».',
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: AppColors.inkMuted),
                ),
              )
            else
              Flexible(
                child: ListView.separated(
                  shrinkWrap: true,
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 16),
                  itemCount: visible.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final option = visible[index];
                    return _OptionTile(
                      option: option,
                      selected: option.id == widget.selectedId,
                      leading: widget.leadingBuilder?.call(option),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _OptionTile extends StatelessWidget {
  const _OptionTile({
    required this.option,
    required this.selected,
    required this.leading,
  });

  final NamedRef option;
  final bool selected;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    final code = option.code;
    final name = option.title ?? option.label;
    if (code == null) {
      return Material(
        color: selected ? AppColors.primary50 : Colors.transparent,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          key: Key('option-${option.id}'),
          borderRadius: BorderRadius.circular(12),
          onTap: () => Navigator.of(context).pop(option),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 56),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Row(
                children: [
                  if (leading != null) ...[leading!, const SizedBox(width: 12)],
                  Expanded(
                    child: Text(
                      option.label,
                      style: TextStyle(
                        fontSize: 16,
                        height: 1.3,
                        color: selected ? AppColors.primary800 : AppColors.ink,
                        fontWeight: selected
                            ? FontWeight.w700
                            : FontWeight.w500,
                      ),
                    ),
                  ),
                  if (selected)
                    const Icon(
                      Icons.check_circle,
                      color: AppColors.primary500,
                      size: 24,
                    ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    return Material(
      color: selected ? AppColors.secondary50 : AppColors.surfacePage,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(
          color: selected ? AppColors.secondary500 : AppColors.line,
          width: selected ? 1.6 : 1,
        ),
      ),
      child: InkWell(
        key: Key('option-${option.id}'),
        borderRadius: BorderRadius.circular(14),
        onTap: () => Navigator.of(context).pop(option),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 68),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                ConstrainedBox(
                  constraints: const BoxConstraints(
                    minWidth: 72,
                    maxWidth: 108,
                  ),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: selected
                          ? AppColors.secondary500
                          : AppColors.surfaceCard,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(
                        color: selected
                            ? AppColors.secondary700
                            : AppColors.secondary100,
                      ),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 8,
                      ),
                      child: Text(
                        code,
                        textAlign: TextAlign.center,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: AppColors.primary900,
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          height: 1.15,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Colors.black,
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      height: 1.25,
                    ),
                  ),
                ),
                if (selected) ...[
                  const SizedBox(width: 8),
                  const Icon(
                    Icons.check_circle,
                    color: AppColors.secondary700,
                    size: 22,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

String _countCaption(String title, int count) {
  final lower = title.toLowerCase();
  final noun = lower.contains('emplacement')
      ? (count > 1 ? 'emplacements' : 'emplacement')
      : lower.contains('zone')
      ? (count > 1 ? 'zones' : 'zone')
      : (count > 1 ? 'éléments' : 'élément');
  return '$count $noun · touchez une ligne';
}
