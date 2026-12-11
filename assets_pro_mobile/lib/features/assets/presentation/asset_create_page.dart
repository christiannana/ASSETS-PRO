import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/photos/asset_photo_compressor.dart';
import '../../../core/photos/asset_photo_pipeline.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/photo_capture_field.dart';
import '../../../core/widgets/request_error_dialog.dart';

class AssetCreatePage extends StatefulWidget {
  const AssetCreatePage({this.scannedCode, super.key});

  /// Present when the agent scanned a code that matches no asset yet.
  final String? scannedCode;

  @override
  State<AssetCreatePage> createState() => _AssetCreatePageState();
}

class _AssetCreatePageState extends State<AssetCreatePage> {
  final _designation = TextEditingController();
  final _valeur = TextEditingController();
  final _photos = AssetPhotoPipeline();
  List<NamedRef> _categories = const [];
  List<NamedRef> _sites = const [];
  List<NamedRef> _zones = const [];
  List<NamedRef> _places = const [];
  String? _categorieId;
  String? _siteId;
  String? _zoneId;
  String? _emplacementId;
  String _etat = 'BON';
  String _statut = 'EN_STOCK';
  String? _photoPath;
  String? _photoSourcePath;
  String? _createdId;
  DateTime _date = DateTime.now();
  var _loading = true;
  var _preparingPhoto = false;
  var _saving = false;
  String? _error;

  bool get _fromScan => widget.scannedCode != null;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  @override
  void dispose() {
    _designation.dispose();
    _valeur.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final api = AppScope.of(context).api;
    try {
      final results = await Future.wait([api.categories(), api.sites()]);
      if (!mounted) return;
      setState(() {
        _categories = results[0];
        _sites = results[1];
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() {
        _error = failure.message;
        _loading = false;
      });
      await presentRequestError(context, failure);
    }
  }

  Future<void> _onSite(String? id) async {
    setState(() {
      _siteId = id;
      _zoneId = null;
      _emplacementId = null;
      _zones = const [];
      _places = const [];
    });
    if (id == null) return;
    try {
      final zones = await AppScope.of(context).api.zones(id);
      if (!mounted) return;
      setState(() => _zones = zones);
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() => _error = failure.message);
      await presentRequestError(context, failure);
    }
  }

  Future<void> _onZone(String? id) async {
    setState(() {
      _zoneId = id;
      _emplacementId = null;
      _places = const [];
    });
    if (id == null) return;
    try {
      final places = await AppScope.of(context).api.places(id);
      if (!mounted) return;
      setState(() => _places = places);
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() => _error = failure.message);
      await presentRequestError(context, failure);
    }
  }

  Future<void> _takePhoto() async {
    setState(() => _preparingPhoto = true);
    try {
      final prepared = await _photos.capture(context);
      if (!mounted || prepared == null) return;
      setState(() {
        _photoPath = prepared.path;
        _photoSourcePath = prepared.sourcePath;
        _error = null;
      });
    } on AssetPhotoException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } on Exception {
      if (!mounted) return;
      setState(
        () => _error = 'La photo n’a pas pu être préparée. Reprenez-la.',
      );
    } finally {
      if (mounted) setState(() => _preparingPhoto = false);
    }
  }

  Future<void> _recropPhoto() async {
    final source = _photoSourcePath;
    if (source == null) return;
    setState(() => _preparingPhoto = true);
    try {
      final prepared = await _photos.recrop(context, source);
      if (!mounted || prepared == null) return;
      setState(() {
        _photoPath = prepared.path;
        _error = null;
      });
    } on AssetPhotoException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } on Exception {
      if (!mounted) return;
      setState(
        () => _error = 'La photo n’a pas pu être préparée. Reprenez-la.',
      );
    } finally {
      if (mounted) setState(() => _preparingPhoto = false);
    }
  }

  Future<void> _save() async {
    final designation = _designation.text.trim();
    final amount = num.tryParse(
      _valeur.text.trim().replaceAll(',', '.').replaceAll(' ', ''),
    );
    if (designation.isEmpty ||
        _categorieId == null ||
        _emplacementId == null ||
        amount == null ||
        _photoPath == null) {
      setState(
        () => _error =
            'La désignation, la catégorie, l’emplacement, la valeur et la photo sont requis.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final api = AppScope.of(context).api;
    final date =
        '${_date.year.toString().padLeft(4, '0')}-${_date.month.toString().padLeft(2, '0')}-${_date.day.toString().padLeft(2, '0')}';
    try {
      _createdId ??= await api.createAsset(
        designation: designation,
        categorieId: _categorieId!,
        emplacementId: _emplacementId!,
        dateAcquisition: date,
        valeurAcquisition: amount,
        etat: _etat,
        statut: _statut,
        photoPath: _photoPath!,
      );
      if (_fromScan) {
        await api.createInventory(
          bienId: _createdId!,
          etat: _etat,
          emplacementId: _emplacementId!,
          photoPath: _photoPath!,
        );
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() {
        _saving = false;
        _error = failure.message;
      });
      await presentRequestError(context, failure);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(
        title: Text(_fromScan ? 'Nouveau bien inventorié' : 'Créer un bien'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                if (_fromScan)
                  _Note(
                    text:
                        'Le code ${widget.scannedCode} ne correspond à aucun bien. La photo sera enregistrée sur le bien, puis sur le constat.',
                  ),
                if (_error != null) ...[
                  Text(
                    _error!,
                    style: const TextStyle(
                      color: AppColors.danger,
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                TextField(
                  key: const Key('field-designation'),
                  controller: _designation,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(labelText: 'Désignation'),
                ),
                const SizedBox(height: 12),
                _Select(
                  label: 'Catégorie',
                  value: _categorieId,
                  items: _categories,
                  onChanged: (value) => setState(() => _categorieId = value),
                ),
                const SizedBox(height: 12),
                _Select(
                  label: 'Site',
                  value: _siteId,
                  items: _sites,
                  onChanged: _onSite,
                ),
                const SizedBox(height: 12),
                _Select(
                  label: 'Zone',
                  value: _zoneId,
                  items: _zones,
                  onChanged: _onZone,
                ),
                const SizedBox(height: 12),
                _Select(
                  label: 'Emplacement',
                  value: _emplacementId,
                  items: _places,
                  onChanged: (value) => setState(() => _emplacementId = value),
                ),
                const SizedBox(height: 12),
                _Select(
                  label: 'État',
                  value: _etat,
                  items: const [
                    NamedRef(id: 'NEUF', label: 'Neuf'),
                    NamedRef(id: 'BON', label: 'Bon'),
                    NamedRef(id: 'USAGE', label: 'Usagé'),
                    NamedRef(id: 'DEFECTUEUX', label: 'Défectueux'),
                    NamedRef(id: 'HORS_SERVICE', label: 'Hors service'),
                  ],
                  onChanged: (value) => setState(() => _etat = value ?? 'BON'),
                ),
                const SizedBox(height: 12),
                _Select(
                  label: 'Statut',
                  value: _statut,
                  items: const [
                    NamedRef(id: 'EN_STOCK', label: 'En stock'),
                    NamedRef(id: 'EN_SERVICE', label: 'En service'),
                  ],
                  onChanged: (value) =>
                      setState(() => _statut = value ?? 'EN_STOCK'),
                ),
                const SizedBox(height: 12),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Date d’acquisition'),
                  subtitle: Text(
                    '${_date.day.toString().padLeft(2, '0')}/${_date.month.toString().padLeft(2, '0')}/${_date.year}',
                  ),
                  trailing: const Icon(
                    Icons.calendar_today,
                    color: AppColors.primary500,
                  ),
                  onTap: () async {
                    final picked = await showDatePicker(
                      context: context,
                      initialDate: _date,
                      firstDate: DateTime(1990),
                      lastDate: DateTime.now(),
                    );
                    if (picked != null) setState(() => _date = picked);
                  },
                ),
                TextField(
                  controller: _valeur,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(
                    labelText: 'Valeur d’acquisition (XAF)',
                  ),
                ),
                const SizedBox(height: 12),
                PhotoCaptureField(
                  path: _photoPath,
                  busy: _preparingPhoto,
                  onCapture: _takePhoto,
                  onRecrop: _photoSourcePath == null ? null : _recropPhoto,
                ),
                const SizedBox(height: 20),
                FilledButton(
                  key: const Key('save-asset'),
                  onPressed: _saving || _preparingPhoto ? null : _save,
                  child: Text(
                    _saving
                        ? 'Enregistrement…'
                        : (_fromScan
                              ? 'Créer et inventorier'
                              : 'Créer le bien'),
                  ),
                ),
              ],
            ),
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.primary50,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: AppColors.line),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Text(
            text,
            style: const TextStyle(color: AppColors.primary900, height: 1.35),
          ),
        ),
      ),
    );
  }
}

class _Select extends StatelessWidget {
  const _Select({
    required this.label,
    required this.value,
    required this.items,
    required this.onChanged,
  });

  final String label;
  final String? value;
  final List<NamedRef> items;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<String>(
      initialValue: items.any((item) => item.id == value) ? value : null,
      decoration: InputDecoration(labelText: label),
      items: [
        for (final item in items)
          DropdownMenuItem(value: item.id, child: Text(item.label)),
      ],
      onChanged: items.isEmpty ? null : onChanged,
    );
  }
}
