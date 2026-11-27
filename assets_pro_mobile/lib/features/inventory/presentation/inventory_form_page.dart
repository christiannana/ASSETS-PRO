import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/app_scope.dart';
import '../../../core/theme/app_colors.dart';
import '../data/photo_capture.dart';
import '../domain/asset_labels.dart';
import '../domain/formats.dart';
import '../domain/inventoried_asset.dart';
import '../domain/reference_catalog.dart';

class InventoryFormPage extends StatefulWidget {
  const InventoryFormPage({required this.barcode, this.existing, super.key});

  final String barcode;
  final InventoriedAsset? existing;

  bool get isEdit => existing != null;

  @override
  State<InventoryFormPage> createState() => _InventoryFormPageState();
}

class _InventoryFormPageState extends State<InventoryFormPage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _designation;
  late final TextEditingController _description;
  late final TextEditingController _marque;
  late final TextEditingController _modele;
  late final TextEditingController _numeroSerie;
  late final TextEditingController _valeur;

  late String? _categorieId;
  late String? _emplacementId;
  late String? _serviceId;
  late String? _centreCoutId;
  late String? _fournisseurId;
  late String _etat;
  late String _statut;
  late String _devise;
  late DateTime _dateAcquisition;
  late final List<String> _originalPhotos;
  final List<String> _photos = [];
  var _saving = false;
  var _saved = false;
  var _takingPhoto = false;

  static const _maxPhotos = 8;

  @override
  void initState() {
    super.initState();
    final current = widget.existing;
    _designation = TextEditingController(text: current?.designation ?? '');
    _description = TextEditingController(text: current?.description ?? '');
    _marque = TextEditingController(text: current?.marque ?? '');
    _modele = TextEditingController(text: current?.modele ?? '');
    _numeroSerie = TextEditingController(text: current?.numeroSerie ?? '');
    _valeur = TextEditingController(
      text: current == null || current.valeurAcquisition == '0.00'
          ? ''
          : current.valeurAcquisition.replaceAll('.', ','),
    );
    _categorieId = current?.categorieId;
    _emplacementId = current?.emplacementId;
    _serviceId = current?.serviceId;
    _centreCoutId = current?.centreCoutId;
    _fournisseurId = current?.fournisseurId;
    _etat = current?.etat ?? 'BON';
    _statut = current?.statut ?? 'EN_SERVICE';
    _devise = current?.devise ?? 'XAF';
    _dateAcquisition = current == null
        ? DateTime.now()
        : DateTime.parse(current.dateAcquisition);
    _originalPhotos = List<String>.from(current?.photos ?? const []);
    _photos.addAll(_originalPhotos);
  }

  @override
  void dispose() {
    if (!_saved) {
      for (final path in _photos) {
        if (!_originalPhotos.contains(path)) deletePhotoFile(path);
      }
    }
    _designation.dispose();
    _description.dispose();
    _marque.dispose();
    _modele.dispose();
    _numeroSerie.dispose();
    _valeur.dispose();
    super.dispose();
  }

  Future<void> _takePhoto() async {
    if (_takingPhoto || _photos.length >= _maxPhotos) return;
    setState(() => _takingPhoto = true);
    try {
      final path = await AppScope.of(context).takePhoto();
      if (!mounted || path == null) return;
      setState(() => _photos.add(path));
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text("La photo n'a pas pu être prise.")),
      );
    } finally {
      if (mounted) setState(() => _takingPhoto = false);
    }
  }

  void _removePhoto(String path) {
    setState(() => _photos.remove(path));
    if (!_originalPhotos.contains(path)) deletePhotoFile(path);
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _dateAcquisition,
      firstDate: DateTime(1990),
      lastDate: DateTime.now().add(const Duration(days: 1)),
      helpText: "Date d'acquisition",
    );
    if (picked == null) return;
    setState(() => _dateAcquisition = picked);
  }

  Future<void> _save() async {
    if (_saving) return;
    if (_formKey.currentState?.validate() != true) return;
    final category = ReferenceCatalog.category(_categorieId);
    final place = ReferenceCatalog.place(_emplacementId);
    final money = normalizeMoney(_valeur.text);
    if (category == null || place == null || money == null) return;

    setState(() => _saving = true);
    final now = DateTime.now();
    final previous = widget.existing;
    final service = ReferenceCatalog.service(_serviceId);
    final costCenter = ReferenceCatalog.costCenter(_centreCoutId);
    final supplier = ReferenceCatalog.supplier(_fournisseurId);
    final asset = InventoriedAsset(
      id: previous?.id ?? newLocalId(),
      codeBarre: widget.barcode.trim(),
      designation: _designation.text.trim(),
      description: blankToNull(_description.text),
      categorieId: category.id,
      categorieLibelle: category.libelle,
      familleLibelle: category.familleLibelle,
      nature: category.nature,
      emplacementId: place.id,
      emplacementLibelle: place.libelle,
      siteNom: place.siteNom,
      serviceId: service?.id,
      serviceNom: service?.libelle,
      centreCoutId: costCenter?.id,
      centreCoutNom: costCenter?.libelle,
      fournisseurId: supplier?.id,
      fournisseurNom: supplier?.libelle,
      etat: _etat,
      statut: _statut,
      marque: blankToNull(_marque.text),
      modele: blankToNull(_modele.text),
      numeroSerie: blankToNull(_numeroSerie.text),
      dateAcquisition: toIsoDate(_dateAcquisition),
      valeurAcquisition: money,
      devise: _devise,
      scannedAt: previous?.scannedAt ?? now,
      updatedAt: now,
      photos: List<String>.from(_photos),
    );

    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await AppScope.of(context).store.save(asset);
    } catch (_) {
      if (!mounted) return;
      setState(() => _saving = false);
      messenger.showSnackBar(
        const SnackBar(content: Text("L'enregistrement local a échoué.")),
      );
      return;
    }
    for (final path in _originalPhotos) {
      if (!_photos.contains(path)) deletePhotoFile(path);
    }
    _saved = true;
    messenger.showSnackBar(
      SnackBar(
        content: Text(widget.isEdit ? 'Bien mis à jour.' : 'Bien inventorié.'),
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 4),
      ),
    );
    navigator.pop();
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(
        title: Text(widget.isEdit ? 'Modifier le bien' : 'Inventorier le bien'),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, thickness: 1, color: AppColors.line),
        ),
      ),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
          children: [
            DecoratedBox(
              decoration: BoxDecoration(
                color: AppColors.primary50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppColors.primary200),
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                child: Row(
                  children: [
                    const Icon(Icons.qr_code_2, color: AppColors.primary500),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Code scanné',
                            style: textTheme.bodyMedium?.copyWith(color: AppColors.inkMuted),
                          ),
                          Text(
                            widget.barcode,
                            key: const Key('scanned-code'),
                            style: textTheme.titleMedium,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (widget.isEdit) ...[
              const SizedBox(height: 10),
              Text(
                'Ce code est déjà inventorié. Les modifications remplacent la fiche locale.',
                style: textTheme.bodyMedium?.copyWith(color: AppColors.inkMuted),
              ),
            ],
            const SizedBox(height: 16),
            _PhotoSection(
              photos: _photos,
              taking: _takingPhoto,
              canAdd: _photos.length < _maxPhotos,
              onTake: _takePhoto,
              onRemove: _removePhoto,
            ),
            _Section(
              title: 'Fiche du bien',
              children: [
                TextFormField(
                  key: const Key('field-designation'),
                  controller: _designation,
                  textCapitalization: TextCapitalization.sentences,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(labelText: 'Désignation'),
                  validator: (value) {
                    if (value == null || value.trim().isEmpty) {
                      return 'Saisissez la désignation.';
                    }
                    return null;
                  },
                ),
                _catalog(
                  key: const Key('field-categorie'),
                  label: 'Catégorie',
                  value: _categorieId,
                  options: [
                    for (final item in ReferenceCatalog.categories)
                      (id: item.id, label: item.libelle),
                  ],
                  onChanged: (value) => setState(() => _categorieId = value),
                  validator: (value) =>
                      value == null || value.isEmpty ? 'Choisissez une catégorie.' : null,
                ),
                _catalog(
                  key: const Key('field-emplacement'),
                  label: 'Emplacement',
                  value: _emplacementId,
                  options: [
                    for (final item in ReferenceCatalog.places)
                      (id: item.id, label: '${item.libelle} — ${item.chemin}'),
                  ],
                  onChanged: (value) => setState(() => _emplacementId = value),
                  validator: (value) =>
                      value == null || value.isEmpty ? 'Choisissez un emplacement.' : null,
                ),
                TextFormField(
                  controller: _description,
                  minLines: 2,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(labelText: 'Description'),
                ),
                TextFormField(
                  controller: _marque,
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(labelText: 'Marque'),
                ),
                TextFormField(
                  controller: _modele,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(labelText: 'Modèle'),
                ),
                TextFormField(
                  controller: _numeroSerie,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(labelText: 'Numéro de série'),
                ),
              ],
            ),
            _Section(
              title: 'Constat',
              children: [
                _choice(
                  key: const Key('field-etat'),
                  label: 'État',
                  value: _etat,
                  entries: conditionLabels,
                  onChanged: (value) => setState(() => _etat = value),
                ),
                _choice(
                  key: const Key('field-statut'),
                  label: 'Statut',
                  value: _statut,
                  entries: statusLabels,
                  onChanged: (value) => setState(() => _statut = value),
                ),
              ],
            ),
            _Section(
              title: 'Affectation',
              children: [
                _catalog(
                  label: 'Service',
                  value: _serviceId,
                  allowEmpty: true,
                  options: [
                    for (final item in ReferenceCatalog.services)
                      (id: item.id, label: item.libelle),
                  ],
                  onChanged: (value) => setState(() => _serviceId = value),
                ),
                _catalog(
                  label: 'Centre de coûts',
                  value: _centreCoutId,
                  allowEmpty: true,
                  options: [
                    for (final item in ReferenceCatalog.costCenters)
                      (id: item.id, label: item.libelle),
                  ],
                  onChanged: (value) => setState(() => _centreCoutId = value),
                ),
                _catalog(
                  label: 'Fournisseur',
                  value: _fournisseurId,
                  allowEmpty: true,
                  options: [
                    for (final item in ReferenceCatalog.suppliers)
                      (id: item.id, label: item.libelle),
                  ],
                  onChanged: (value) => setState(() => _fournisseurId = value),
                ),
              ],
            ),
            _Section(
              title: 'Acquisition',
              children: [
                InkWell(
                  onTap: _pickDate,
                  borderRadius: BorderRadius.circular(6),
                  child: InputDecorator(
                    decoration: const InputDecoration(
                      labelText: "Date d'acquisition",
                      suffixIcon: Icon(Icons.calendar_today_outlined),
                    ),
                    child: Text(formatIsoDate(toIsoDate(_dateAcquisition))),
                  ),
                ),
                TextFormField(
                  key: const Key('field-valeur'),
                  controller: _valeur,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,\s]'))],
                  decoration: const InputDecoration(
                    labelText: "Valeur d'acquisition",
                    helperText: 'Laissez vide si elle est inconnue.',
                  ),
                  validator: (value) =>
                      normalizeMoney(value ?? '') == null ? 'Saisissez un montant valide.' : null,
                ),
                _catalog(
                  label: 'Devise',
                  value: _devise,
                  options: [
                    for (final code in ReferenceCatalog.currencies) (id: code, label: code),
                  ],
                  onChanged: (value) {
                    if (value != null) setState(() => _devise = value);
                  },
                ),
              ],
            ),
          ],
        ),
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          color: AppColors.surfaceCard,
          border: Border(top: BorderSide(color: AppColors.line)),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: FilledButton(
              key: const Key('save-asset'),
              onPressed: _saving ? null : _save,
              child: Text(
                _saving
                    ? 'Enregistrement…'
                    : widget.isEdit
                    ? 'Enregistrer les modifications'
                    : "Enregistrer l'inventaire",
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _choice({
    required Key key,
    required String label,
    required String value,
    required Map<String, String> entries,
    required ValueChanged<String> onChanged,
  }) {
    return DropdownButtonFormField<String>(
      key: key,
      initialValue: value,
      isExpanded: true,
      decoration: InputDecoration(labelText: label),
      items: [
        for (final entry in entries.entries)
          DropdownMenuItem(value: entry.key, child: Text(entry.value)),
      ],
      onChanged: (next) {
        if (next != null) onChanged(next);
      },
    );
  }

  Widget _catalog({
    Key? key,
    required String label,
    required String? value,
    required List<({String id, String label})> options,
    required ValueChanged<String?> onChanged,
    bool allowEmpty = false,
    String? Function(String?)? validator,
  }) {
    return DropdownButtonFormField<String>(
      key: key,
      initialValue: value == null || value.isEmpty ? '' : value,
      isExpanded: true,
      menuMaxHeight: 320,
      decoration: InputDecoration(labelText: label),
      items: [
        if (allowEmpty)
          const DropdownMenuItem(value: '', child: Text('Non renseigné')),
        if (!allowEmpty) const DropdownMenuItem(value: '', child: Text('Choisir')),
        for (final option in options)
          DropdownMenuItem(value: option.id, child: Text(option.label)),
      ],
      onChanged: (next) => onChanged(next == null || next.isEmpty ? null : next),
      validator: validator,
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.surfaceCard,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: AppColors.line),
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                title,
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: AppColors.primary800,
                  fontSize: 15,
                ),
              ),
              const SizedBox(height: 12),
              for (var index = 0; index < children.length; index++) ...[
                if (index > 0) const SizedBox(height: 12),
                children[index],
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _PhotoSection extends StatelessWidget {
  const _PhotoSection({
    required this.photos,
    required this.taking,
    required this.canAdd,
    required this.onTake,
    required this.onRemove,
  });

  final List<String> photos;
  final bool taking;
  final bool canAdd;
  final VoidCallback onTake;
  final ValueChanged<String> onRemove;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.surfaceCard,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: AppColors.line),
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Photos',
                      style: textTheme.titleMedium?.copyWith(
                        color: AppColors.primary800,
                        fontSize: 15,
                      ),
                    ),
                  ),
                  Text(
                    '${photos.length}',
                    style: textTheme.bodyMedium?.copyWith(color: AppColors.inkMuted),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                'Photographiez le bien sous un ou plusieurs angles.',
                style: textTheme.bodyMedium?.copyWith(color: AppColors.inkMuted),
              ),
              const SizedBox(height: 12),
              SizedBox(
                height: 96,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    for (var index = 0; index < photos.length; index++) ...[
                      _PhotoThumb(
                        key: Key('photo-$index'),
                        path: photos[index],
                        onRemove: () => onRemove(photos[index]),
                      ),
                      const SizedBox(width: 8),
                    ],
                    _TakePhotoButton(busy: taking, enabled: canAdd && !taking, onPressed: onTake),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PhotoThumb extends StatelessWidget {
  const _PhotoThumb({required this.path, required this.onRemove, super.key});

  final String path;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 96,
      height: 96,
      child: Stack(
        children: [
          Positioned.fill(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.file(
                File(path),
                fit: BoxFit.cover,
                errorBuilder: (context, error, stack) => const ColoredBox(
                  color: AppColors.primary50,
                  child: Icon(Icons.broken_image_outlined, color: AppColors.inkMuted),
                ),
              ),
            ),
          ),
          Positioned(
            top: 4,
            right: 4,
            child: Material(
              color: const Color(0xCC1B2430),
              shape: const CircleBorder(),
              clipBehavior: Clip.antiAlias,
              child: IconButton(
                tooltip: 'Retirer la photo',
                onPressed: onRemove,
                icon: const Icon(Icons.close, color: Colors.white, size: 16),
                visualDensity: VisualDensity.compact,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints.tightFor(width: 28, height: 28),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TakePhotoButton extends StatelessWidget {
  const _TakePhotoButton({required this.busy, required this.enabled, required this.onPressed});

  final bool busy;
  final bool enabled;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 96,
      height: 96,
      child: OutlinedButton(
        key: const Key('take-photo'),
        onPressed: enabled ? onPressed : null,
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.primary500,
          side: const BorderSide(color: AppColors.primary200),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          padding: const EdgeInsets.symmetric(horizontal: 8),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(busy ? Icons.hourglass_top : Icons.photo_camera_outlined, size: 22),
            const SizedBox(height: 6),
            Text(
              busy ? 'Patientez' : 'Prendre une photo',
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, height: 1.2),
            ),
          ],
        ),
      ),
    );
  }
}
