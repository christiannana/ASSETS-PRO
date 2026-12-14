import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/photos/asset_photo_compressor.dart';
import '../../../core/photos/asset_photo_pipeline.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/confirm_operation_dialog.dart';
import '../../../core/widgets/form/form_section.dart';
import '../../../core/widgets/form/form_decoration.dart';
import '../../../core/widgets/form/picker_field.dart';
import '../../../core/widgets/photo_capture_field.dart';
import '../../../core/widgets/request_error_dialog.dart';
import '../../inventory/domain/formats.dart';
import '../../inventory/presentation/already_inventoried_dialog.dart';
import '../domain/asset_options.dart';

class AssetCreatePage extends StatefulWidget {
  const AssetCreatePage({this.scannedCode, this.editing, super.key});

  /// Present when the agent scanned a code that matches no asset yet.
  final String? scannedCode;

  /// Present when an existing asset is opened from the home list.
  final HomeEntry? editing;

  @override
  State<AssetCreatePage> createState() => _AssetCreatePageState();
}

class _AssetCreatePageState extends State<AssetCreatePage> {
  static final _codePattern = RegExp(r'^[A-Z0-9][A-Z0-9_-]{0,39}$');

  final _code = TextEditingController();
  final _designation = TextEditingController();
  final _valeur = TextEditingController();
  final _photos = AssetPhotoPipeline();
  final _scroll = ScrollController();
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
  var _loadingZones = false;
  var _loadingPlaces = false;
  var _preparingPhoto = false;
  var _saving = false;
  var _submitted = false;
  String? _error;

  bool get _editing => widget.editing != null;

  bool get _fromScan => widget.scannedCode != null && !_editing;

  num? get _amount => num.tryParse(
    _valeur.text.trim().replaceAll(',', '.').replaceAll(' ', ''),
  );

  String? get _codeError {
    if (!_submitted) return null;
    final code = _normalizedCode;
    if (code.isEmpty) return 'Saisissez le code du bien.';
    if (!_codePattern.hasMatch(code)) {
      return 'Lettres, chiffres, _ ou -, 40 caractères au plus.';
    }
    return null;
  }

  String get _normalizedCode =>
      _code.text.replaceAll(RegExp(r'\s+'), '').toUpperCase();

  String? get _designationError =>
      _submitted && _designation.text.trim().isEmpty
      ? 'Saisissez la désignation du bien.'
      : null;

  String? get _valueError => _submitted && _amount == null
      ? 'Saisissez un montant valide, par exemple 150000.'
      : null;

  String? get _categoryError =>
      _submitted && _categorieId == null ? 'Choisissez une catégorie.' : null;

  /// Only the first missing level of site > zone > place is flagged.
  String? _placeError(String level) {
    if (!_submitted || _emplacementId != null) return null;
    final missing = _siteId == null
        ? 'site'
        : (_zoneId == null ? 'zone' : 'emplacement');
    if (missing != level) return null;
    return level == 'emplacement'
        ? 'Choisissez l’emplacement du bien.'
        : 'Choisissez d’abord le $level.';
  }

  String? get _photoError =>
      _submitted &&
          _photoPath == null &&
          (widget.editing?.photoUrl ?? '').isEmpty
      ? 'La photo est obligatoire.'
      : null;

  @override
  void initState() {
    super.initState();
    final editing = widget.editing;
    if (editing != null) {
      _code.text = editing.subtitle;
      _designation.text = editing.title;
      final amount = editing.valeurAcquisition;
      if (amount != null) {
        _valeur.text = amount == amount.roundToDouble()
            ? amount.toInt().toString()
            : amount.toString();
      }
      _categorieId = editing.categorieId;
      _etat = canonicalCondition(editing.etat);
      _statut = editing.statut ?? 'EN_STOCK';
      _siteId = editing.siteId;
      _zoneId = editing.zoneId;
      _emplacementId = editing.emplacementId;
      final parsed = DateTime.tryParse(editing.dateAcquisition ?? '');
      if (parsed != null) _date = parsed;
    } else {
      _code.text = widget.scannedCode ?? '';
    }
    _code.addListener(_refresh);
    _designation.addListener(_refresh);
    _valeur.addListener(_refresh);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  void _refresh() {
    if (_submitted && mounted) setState(() {});
  }

  @override
  void dispose() {
    _code.dispose();
    _designation.dispose();
    _valeur.dispose();
    _scroll.dispose();
    super.dispose();
  }

  List<NamedRef> _withCurrent(
    List<NamedRef> options,
    String? id,
    String? label,
  ) {
    if (id == null || options.any((option) => option.id == id)) return options;
    if (label == null || label.isEmpty) return options;
    return [NamedRef(id: id, label: label), ...options];
  }

  Future<void> _load() async {
    final api = AppScope.of(context).api;
    try {
      final results = await Future.wait([api.categories(), api.sites()]);
      if (!mounted) return;
      final edit = widget.editing;
      var zones = const <NamedRef>[];
      var places = const <NamedRef>[];
      if (edit?.siteId != null) {
        zones = await api.zones(edit!.siteId!);
        if (!mounted) return;
        if (edit.zoneId != null) {
          places = await api.places(edit.zoneId!);
          if (!mounted) return;
        }
      }
      setState(() {
        _categories = _withCurrent(
          results[0],
          edit?.categorieId,
          edit?.categorieLabel,
        );
        _sites = _withCurrent(results[1], edit?.siteId, edit?.siteLabel);
        _zones = _withCurrent(zones, edit?.zoneId, edit?.zoneLabel);
        _places = _withCurrent(
          places,
          edit?.emplacementId,
          edit?.emplacementLabel,
        );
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
      _loadingZones = id != null;
      _loadingPlaces = false;
    });
    if (id == null) return;
    try {
      final zones = await AppScope.of(context).api.zones(id);
      if (!mounted || _siteId != id) return;
      setState(() {
        _zones = zones;
        _loadingZones = false;
      });
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() {
        _error = failure.message;
        _loadingZones = false;
      });
      await presentRequestError(context, failure);
    }
  }

  Future<void> _onZone(String? id) async {
    setState(() {
      _zoneId = id;
      _emplacementId = null;
      _places = const [];
      _loadingPlaces = id != null;
    });
    if (id == null) return;
    try {
      final places = await AppScope.of(context).api.places(id);
      if (!mounted || _zoneId != id) return;
      setState(() {
        _places = places;
        _loadingPlaces = false;
      });
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() {
        _error = failure.message;
        _loadingPlaces = false;
      });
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
    final code = _normalizedCode;
    final amount = _amount;
    setState(() => _submitted = true);
    if (code.isEmpty ||
        !_codePattern.hasMatch(code) ||
        designation.isEmpty ||
        _categorieId == null ||
        _emplacementId == null ||
        amount == null ||
        (_photoPath == null && (widget.editing?.photoUrl ?? '').isEmpty)) {
      setState(
        () => _error = 'Complétez les champs signalés en rouge pour continuer.',
      );
      if (_scroll.hasClients) {
        _scroll.animateTo(
          0,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
      return;
    }
    final confirmed = await confirmOperation(
      context,
      title: _editing
          ? 'Enregistrer les modifications ?'
          : (_fromScan ? 'Créer et inventorier ?' : 'Créer ce bien ?'),
      detail: '$designation\n$code',
    );
    if (!confirmed || !mounted) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final api = AppScope.of(context).api;
    final date = toIsoDate(_date);
    try {
      final editing = widget.editing;
      if (editing != null) {
        final version = editing.version;
        if (version == null) {
          setState(() {
            _saving = false;
            _error = 'Ce bien ne peut pas être modifié pour le moment.';
          });
          return;
        }
        await api.updateAsset(
          id: editing.id,
          version: version,
          designation: designation,
          categorieId: _categorieId!,
          emplacementId: _emplacementId!,
          dateAcquisition: date,
          valeurAcquisition: amount,
          etat: _etat,
          statut: _statut,
          photoPath: _photoPath,
        );
        if (!mounted) return;
        Navigator.of(context).pop(true);
        return;
      }
      _createdId ??= await api.createAsset(
        codeBien: code,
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
      if (_fromScan && isAlreadyInventoried(error)) {
        setState(() => _saving = false);
        await notifyAlreadyInventoried(
          context,
          designation: _designation.text.trim(),
          code: _normalizedCode,
        );
        if (mounted) Navigator.of(context).pop(true);
        return;
      }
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
        title: Text(
          _editing
              ? 'Modifier le bien'
              : (_fromScan ? 'Nouveau bien inventorié' : 'Créer un bien'),
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              controller: _scroll,
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
              children: [
                if (_fromScan) ...[
                  FormNote(
                    text:
                        'Le code ${widget.scannedCode} ne correspond à aucun bien. Il est proposé comme code du nouveau bien. La photo sera enregistrée sur le bien, puis sur le constat.',
                  ),
                  const SizedBox(height: 16),
                ],
                if (_error != null) ...[
                  FormErrorBanner(message: _error!),
                  const SizedBox(height: 16),
                ],
                FormSectionCard(
                  title: 'Identification',
                  children: [
                    TextField(
                      key: const Key('field-code'),
                      controller: _code,
                      readOnly: _editing,
                      textCapitalization: TextCapitalization.characters,
                      textInputAction: TextInputAction.next,
                      autocorrect: false,
                      decoration: appFieldDecoration(
                        label: 'Code du bien',
                        icon: Icons.tag_outlined,
                        errorText: _codeError,
                      ),
                    ),
                    TextField(
                      key: const Key('field-designation'),
                      controller: _designation,
                      textCapitalization: TextCapitalization.sentences,
                      textInputAction: TextInputAction.next,
                      decoration: appFieldDecoration(
                        label: 'Désignation',
                        icon: Icons.edit_outlined,
                        errorText: _designationError,
                      ),
                    ),
                    PickerField(
                      key: const Key('field-categorie'),
                      label: 'Catégorie',
                      icon: Icons.category_outlined,
                      sheetTitle: 'Choisir une catégorie',
                      options: _categories,
                      valueId: _categorieId,
                      errorText: _categoryError,
                      emptyHint: 'Aucune catégorie disponible',
                      onSelected: (option) =>
                          setState(() => _categorieId = option.id),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                FormSectionCard(
                  title: 'Localisation',
                  subtitle: 'Site, zone puis emplacement du bien.',
                  children: [
                    PickerField(
                      key: const Key('field-site'),
                      label: 'Site',
                      icon: Icons.apartment_outlined,
                      sheetTitle: 'Choisir un site',
                      options: _sites,
                      valueId: _siteId,
                      errorText: _placeError('site'),
                      emptyHint: 'Aucun site disponible',
                      onSelected: (option) => _onSite(option.id),
                    ),
                    PickerField(
                      key: const Key('field-zone'),
                      label: 'Zone',
                      icon: Icons.map_outlined,
                      sheetTitle: 'Choisir une zone',
                      options: _zones,
                      valueId: _zoneId,
                      enabled: _siteId != null,
                      loading: _loadingZones,
                      disabledHint: 'Choisissez d’abord un site',
                      emptyHint: 'Aucune zone sur ce site',
                      errorText: _placeError('zone'),
                      onSelected: (option) => _onZone(option.id),
                    ),
                    PickerField(
                      key: const Key('field-emplacement'),
                      label: 'Emplacement',
                      icon: Icons.pin_drop_outlined,
                      sheetTitle: 'Choisir un emplacement',
                      options: _places,
                      valueId: _emplacementId,
                      enabled: _zoneId != null,
                      loading: _loadingPlaces,
                      disabledHint: 'Choisissez d’abord une zone',
                      emptyHint: 'Aucun emplacement dans cette zone',
                      errorText: _placeError('emplacement'),
                      onSelected: (option) =>
                          setState(() => _emplacementId = option.id),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                FormSectionCard(
                  title: 'État et statut',
                  children: [
                    PickerField(
                      key: const Key('field-etat'),
                      label: 'État',
                      icon: Icons.health_and_safety_outlined,
                      sheetTitle: 'Choisir l’état',
                      options: assetConditions,
                      valueId: _etat,
                      leadingBuilder: conditionLeading,
                      onSelected: (option) => setState(() => _etat = option.id),
                    ),
                    PickerField(
                      key: const Key('field-statut'),
                      label: 'Statut',
                      icon: Icons.flag_outlined,
                      sheetTitle: 'Choisir le statut',
                      options: assetStatuses,
                      valueId: _statut,
                      onSelected: (option) =>
                          setState(() => _statut = option.id),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                FormSectionCard(
                  title: 'Acquisition',
                  children: [
                    TapField(
                      key: const Key('field-date'),
                      label: 'Date d’acquisition',
                      icon: Icons.event_outlined,
                      trailingIcon: Icons.calendar_today_outlined,
                      valueText: formatIsoDate(toIsoDate(_date)),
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
                      key: const Key('field-valeur'),
                      controller: _valeur,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: appFieldDecoration(
                        label: 'Valeur d’acquisition',
                        icon: Icons.payments_outlined,
                        suffixText: 'XAF',
                        errorText: _valueError,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                PhotoCaptureField(
                  path: _photoPath,
                  networkUrl: widget.editing?.photoUrl,
                  busy: _preparingPhoto,
                  errorText: _photoError,
                  onCapture: _takePhoto,
                  onRecrop: _photoSourcePath == null ? null : _recropPhoto,
                ),
              ],
            ),
      bottomNavigationBar: _loading
          ? null
          : FormActionBar(
              buttonKey: const Key('save-asset'),
              busy: _saving,
              icon: _editing
                  ? Icons.save_outlined
                  : (_fromScan ? Icons.qr_code_scanner : Icons.check),
              label: _saving
                  ? 'Enregistrement…'
                  : (_editing
                        ? 'Enregistrer'
                        : (_fromScan
                              ? 'Créer et inventorier'
                              : 'Créer le bien')),
              onPressed: _saving || _preparingPhoto ? null : _save,
            ),
    );
  }
}
