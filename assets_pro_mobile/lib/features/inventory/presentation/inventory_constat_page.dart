import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/photos/asset_photo_compressor.dart';
import '../../../core/photos/asset_photo_pipeline.dart';
import '../../../core/settings/locked_place.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/confirm_operation_dialog.dart';
import 'already_inventoried_dialog.dart';
import '../../../core/widgets/form/form_decoration.dart';
import '../../../core/widgets/form/form_section.dart';
import '../../../core/widgets/form/picker_field.dart';
import '../../../core/widgets/photo_capture_field.dart';
import '../../../core/widgets/request_error_dialog.dart';
import '../../assets/domain/asset_options.dart';

class InventoryConstatPage extends StatefulWidget {
  const InventoryConstatPage({
    required this.asset,
    this.inventoryId,
    this.existingPhotoUrl,
    this.initialComment,
    super.key,
  });

  final ScannedAsset asset;

  /// Set when an existing constat is opened from the home list.
  final String? inventoryId;
  final String? existingPhotoUrl;
  final String? initialComment;

  @override
  State<InventoryConstatPage> createState() => _InventoryConstatPageState();
}

class _InventoryConstatPageState extends State<InventoryConstatPage> {
  final _commentaire = TextEditingController();
  final _photos = AssetPhotoPipeline();
  final _scroll = ScrollController();
  List<NamedRef> _sites = const [];
  List<NamedRef> _zones = const [];
  List<NamedRef> _places = const [];
  String? _siteId;
  String? _zoneId;
  String? _emplacementId;
  String? _photoPath;
  String? _photoSourcePath;
  late String _etat;
  var _loading = true;
  var _loadingZones = false;
  var _loadingPlaces = false;
  var _preparingPhoto = false;
  var _saving = false;
  var _submitted = false;
  var _fromLock = false;
  String? _error;

  /// Only the first missing level of site > zone > place is flagged.
  String? _placeError(String level) {
    if (!_submitted || _emplacementId != null) return null;
    final missing = _siteId == null
        ? 'site'
        : (_zoneId == null ? 'zone' : 'emplacement');
    if (missing != level) return null;
    return level == 'emplacement'
        ? 'Choisissez l’emplacement constaté.'
        : 'Choisissez d’abord le $level.';
  }

  String? get _photoError =>
      _submitted &&
          _photoPath == null &&
          (widget.existingPhotoUrl ?? '').isEmpty
      ? 'La photo est obligatoire.'
      : null;

  bool get _editing => widget.inventoryId != null;

  @override
  void initState() {
    super.initState();
    _etat = canonicalCondition(widget.asset.etat);
    _commentaire.text = widget.initialComment ?? '';
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  @override
  void dispose() {
    _commentaire.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final api = AppScope.of(context).api;
    final asset = widget.asset;
    try {
      final sites = await api.sites();
      if (!mounted) return;
      final locked = _editing ? null : await LockedPlaceStore().read();
      if (!mounted) return;
      final siteId = _kept(locked?.siteId ?? asset.siteId);
      var zones = const <NamedRef>[];
      var places = const <NamedRef>[];
      String? zoneId;
      String? placeId;
      if (siteId != null) {
        zones = await api.zones(siteId);
        if (!mounted) return;
        zoneId = _kept(
          locked != null && locked.siteId == siteId
              ? locked.zoneId
              : asset.zoneId,
        );
        if (zoneId != null) {
          places = await api.places(zoneId);
          if (!mounted) return;
          placeId = _kept(
            locked != null && locked.zoneId == zoneId
                ? locked.emplacementId
                : asset.emplacementId,
          );
        }
      }
      final usingLock = locked != null && placeId == locked.emplacementId;
      final siteLabel = usingLock ? locked.siteLabel : asset.siteLabel;
      final zoneLabel = usingLock ? locked.zoneLabel : asset.zoneLabel;
      final placeLabel = usingLock
          ? locked.emplacementLabel
          : asset.emplacementLabel;
      setState(() {
        _sites = _withCurrent(sites, siteId, siteLabel);
        _zones = _withCurrent(zones, zoneId, zoneLabel);
        _places = _withCurrent(places, placeId, placeLabel);
        _siteId = siteId;
        _zoneId = zoneId;
        _emplacementId = placeId;
        _fromLock = usingLock;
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

  String? _kept(String? id) {
    if (id == null || id.isEmpty) return null;
    return id;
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
    setState(() => _submitted = true);
    if (_emplacementId == null ||
        (_photoPath == null && (widget.existingPhotoUrl ?? '').isEmpty)) {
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
    final asset = widget.asset;
    final confirmed = await confirmOperation(
      context,
      title: _editing
          ? 'Enregistrer les modifications ?'
          : 'Enregistrer ce constat ?',
      detail: '${asset.designation}\n${asset.codeBien}',
    );
    if (!confirmed || !mounted) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final inventoryId = widget.inventoryId;
      if (inventoryId != null) {
        await AppScope.of(context).api.updateInventory(
          id: inventoryId,
          etat: _etat,
          emplacementId: _emplacementId!,
          commentaire: _commentaire.text.trim(),
          photoPath: _photoPath,
        );
      } else {
        await AppScope.of(context).api.createInventory(
          bienId: widget.asset.id,
          etat: _etat,
          emplacementId: _emplacementId!,
          commentaire: _commentaire.text.trim(),
          photoPath: _photoPath!,
        );
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      if (!_editing && isAlreadyInventoried(error)) {
        setState(() => _saving = false);
        await notifyAlreadyInventoried(
          context,
          designation: widget.asset.designation,
          code: widget.asset.codeBien,
        );
        if (mounted) Navigator.of(context).pop(false);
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
    final asset = widget.asset;
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(
        title: Text(_editing ? 'Modifier le constat' : 'Inventorier'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              controller: _scroll,
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
              children: [
                _AssetHeader(asset: asset),
                const SizedBox(height: 16),
                if (_error != null) ...[
                  FormErrorBanner(message: _error!),
                  const SizedBox(height: 16),
                ],
                FormSectionCard(
                  title: 'Constat',
                  subtitle: 'État du bien observé sur place.',
                  children: [
                    PickerField(
                      key: const Key('field-etat'),
                      label: 'État constaté',
                      icon: Icons.health_and_safety_outlined,
                      sheetTitle: 'Choisir l’état constaté',
                      options: assetConditions,
                      valueId: _etat,
                      leadingBuilder: conditionLeading,
                      onSelected: (option) => setState(() => _etat = option.id),
                    ),
                    TextField(
                      key: const Key('field-commentaire'),
                      controller: _commentaire,
                      minLines: 3,
                      maxLines: 5,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: appFieldDecoration(
                        label: 'Commentaire (facultatif)',
                        icon: Icons.notes_outlined,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                FormSectionCard(
                  title: 'Emplacement constaté',
                  subtitle: _fromLock
                      ? 'Repris de vos paramètres. Modifiez-le pour ce constat seulement.'
                      : 'Repris du bien. Modifiez-le si l’emplacement a changé.',
                  children: [
                    PickerField(
                      key: const Key('field-site'),
                      label: 'Site constaté',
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
                      label: 'Zone constatée',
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
                      label: 'Emplacement constaté',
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
                PhotoCaptureField(
                  path: _photoPath,
                  networkUrl: widget.existingPhotoUrl,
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
              buttonKey: const Key('save-inventory'),
              busy: _saving,
              icon: Icons.task_alt,
              label: _saving
                  ? 'Enregistrement…'
                  : (_editing ? 'Enregistrer' : 'Enregistrer le constat'),
              onPressed: _saving || _preparingPhoto ? null : _save,
            ),
    );
  }
}

/// Asset being inventoried: name, code and the condition on record.
class _AssetHeader extends StatelessWidget {
  const _AssetHeader({required this.asset});

  final ScannedAsset asset;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.primary500,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            const DecoratedBox(
              decoration: BoxDecoration(
                color: Color(0x26FFFFFF),
                shape: BoxShape.circle,
              ),
              child: Padding(
                padding: EdgeInsets.all(12),
                child: Icon(
                  Icons.inventory_2_outlined,
                  color: Colors.white,
                  size: 26,
                ),
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    asset.designation,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      height: 1.25,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    asset.codeBien,
                    style: const TextStyle(
                      color: Color(0xFFD3DEEB),
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const SizedBox(height: 10),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 10,
                            height: 10,
                            decoration: BoxDecoration(
                              color: conditionColor(asset.etat),
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            'État actuel : ${conditionLabel(asset.etat)}',
                            style: const TextStyle(
                              color: AppColors.ink,
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
