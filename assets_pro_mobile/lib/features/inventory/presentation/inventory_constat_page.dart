import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/photos/asset_photo_compressor.dart';
import '../../../core/photos/asset_photo_pipeline.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/photo_capture_field.dart';
import '../../../core/widgets/request_error_dialog.dart';

class InventoryConstatPage extends StatefulWidget {
  const InventoryConstatPage({required this.asset, super.key});

  final ScannedAsset asset;

  @override
  State<InventoryConstatPage> createState() => _InventoryConstatPageState();
}

class _InventoryConstatPageState extends State<InventoryConstatPage> {
  final _commentaire = TextEditingController();
  final _photos = AssetPhotoPipeline();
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
  var _preparingPhoto = false;
  var _saving = false;
  String? _error;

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
    });
    if (id == null) return;
    try {
      final zones = await AppScope.of(context).api.zones(id);
      if (mounted) setState(() => _zones = zones);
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
      if (mounted) setState(() => _places = places);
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
    if (_emplacementId == null || _photoPath == null) {
      setState(
        () => _error = 'La photo et l’emplacement constaté sont requis.',
      );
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
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                Text(
                  asset.designation,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 4),
                Text(
                  asset.codeBien,
                  style: const TextStyle(color: AppColors.inkMuted),
                ),
                const SizedBox(height: 16),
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
                DropdownButtonFormField<String>(
                  initialValue: _etat,
                  decoration: const InputDecoration(labelText: 'État constaté'),
                  items: const [
                    DropdownMenuItem(value: 'NEUF', child: Text('Neuf')),
                    DropdownMenuItem(value: 'BON', child: Text('Bon')),
                    DropdownMenuItem(value: 'USAGE', child: Text('Usagé')),
                    DropdownMenuItem(
                      value: 'DEFECTUEUX',
                      child: Text('Défectueux'),
                    ),
                    DropdownMenuItem(
                      value: 'HORS_SERVICE',
                      child: Text('Hors service'),
                    ),
                  ],
                  onChanged: (value) => setState(() => _etat = value ?? 'BON'),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _sites.any((item) => item.id == _siteId)
                      ? _siteId
                      : null,
                  decoration: const InputDecoration(labelText: 'Site constaté'),
                  items: [
                    for (final item in _sites)
                      DropdownMenuItem(value: item.id, child: Text(item.label)),
                  ],
                  onChanged: _onSite,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _zones.any((item) => item.id == _zoneId)
                      ? _zoneId
                      : null,
                  decoration: const InputDecoration(
                    labelText: 'Zone constatée',
                  ),
                  items: [
                    for (final item in _zones)
                      DropdownMenuItem(value: item.id, child: Text(item.label)),
                  ],
                  onChanged: _zones.isEmpty ? null : _onZone,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _places.any((item) => item.id == _emplacementId)
                      ? _emplacementId
                      : null,
                  decoration: const InputDecoration(
                    labelText: 'Emplacement constaté',
                  ),
                  items: [
                    for (final item in _places)
                      DropdownMenuItem(value: item.id, child: Text(item.label)),
                  ],
                  onChanged: _places.isEmpty
                      ? null
                      : (value) => setState(() => _emplacementId = value),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _commentaire,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Commentaire'),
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
                  onPressed: _saving || _preparingPhoto ? null : _save,
                  child: Text(
                    _saving ? 'Enregistrement…' : 'Enregistrer le constat',
                  ),
                ),
              ],
            ),
    );
  }
}
