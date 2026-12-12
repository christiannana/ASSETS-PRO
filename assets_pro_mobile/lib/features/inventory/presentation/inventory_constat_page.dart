import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/photos/asset_photo_compressor.dart';
import '../../../core/photos/asset_photo_pipeline.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/form/form_decoration.dart';
import '../../../core/widgets/form/form_section.dart';
import '../../../core/widgets/form/picker_field.dart';
import '../../../core/widgets/photo_capture_field.dart';
import '../../../core/widgets/request_error_dialog.dart';
import '../../assets/domain/asset_options.dart';

class InventoryConstatPage extends StatefulWidget {
  const InventoryConstatPage({required this.asset, super.key});

  final ScannedAsset asset;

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
      _submitted && _photoPath == null ? 'La photo est obligatoire.' : null;

  @override
  void initState() {
    super.initState();
    _etat = widget.asset.etat;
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
    try {
      final sites = await AppScope.of(context).api.sites();
      if (!mounted) return;
      setState(() {
        _sites = sites;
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
    setState(() => _submitted = true);
    if (_emplacementId == null || _photoPath == null) {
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
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await AppScope.of(context).api.createInventory(
        bienId: widget.asset.id,
        etat: _etat,
        emplacementId: _emplacementId!,
        commentaire: _commentaire.text.trim(),
        photoPath: _photoPath!,
      );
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
    final asset = widget.asset;
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(title: const Text('Inventorier')),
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
                  icon: Icons.fact_check_outlined,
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
                  icon: Icons.place_outlined,
                  title: 'Emplacement constaté',
                  subtitle: 'Où se trouve le bien en ce moment.',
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
              label: _saving ? 'Enregistrement…' : 'Enregistrer le constat',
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
