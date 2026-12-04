import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/theme/app_colors.dart';

class InventoryConstatPage extends StatefulWidget {
  const InventoryConstatPage({required this.asset, super.key});

  final ScannedAsset asset;

  @override
  State<InventoryConstatPage> createState() => _InventoryConstatPageState();
}

class _InventoryConstatPageState extends State<InventoryConstatPage> {
  final _commentaire = TextEditingController();
  List<NamedRef> _sites = const [];
  List<NamedRef> _zones = const [];
  List<NamedRef> _places = const [];
  String? _siteId;
  String? _zoneId;
  String? _emplacementId;
  late String _etat;
  var _loading = true;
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
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.message;
        _loading = false;
      });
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
    final zones = await AppScope.of(context).api.zones(id);
    if (mounted) setState(() => _zones = zones);
  }

  Future<void> _onZone(String? id) async {
    setState(() {
      _zoneId = id;
      _emplacementId = null;
      _places = const [];
    });
    if (id == null) return;
    final places = await AppScope.of(context).api.places(id);
    if (mounted) setState(() => _places = places);
  }

  Future<void> _save() async {
    if (_emplacementId == null) {
      setState(() => _error = 'Choisissez l’emplacement constaté.');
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
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = error.message;
      });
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
                Text(asset.designation, style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 4),
                Text(asset.codeBien, style: const TextStyle(color: AppColors.inkMuted)),
                const SizedBox(height: 16),
                if (_error != null) ...[
                  Text(_error!, style: const TextStyle(color: AppColors.danger, height: 1.35)),
                  const SizedBox(height: 12),
                ],
                DropdownButtonFormField<String>(
                  initialValue: _etat,
                  decoration: const InputDecoration(labelText: 'État constaté'),
                  items: const [
                    DropdownMenuItem(value: 'NEUF', child: Text('Neuf')),
                    DropdownMenuItem(value: 'BON', child: Text('Bon')),
                    DropdownMenuItem(value: 'USAGE', child: Text('Usagé')),
                    DropdownMenuItem(value: 'DEFECTUEUX', child: Text('Défectueux')),
                    DropdownMenuItem(value: 'HORS_SERVICE', child: Text('Hors service')),
                  ],
                  onChanged: (value) => setState(() => _etat = value ?? 'BON'),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _sites.any((item) => item.id == _siteId) ? _siteId : null,
                  decoration: const InputDecoration(labelText: 'Site constaté'),
                  items: [for (final item in _sites) DropdownMenuItem(value: item.id, child: Text(item.label))],
                  onChanged: _onSite,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _zones.any((item) => item.id == _zoneId) ? _zoneId : null,
                  decoration: const InputDecoration(labelText: 'Zone constatée'),
                  items: [for (final item in _zones) DropdownMenuItem(value: item.id, child: Text(item.label))],
                  onChanged: _zones.isEmpty ? null : _onZone,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _places.any((item) => item.id == _emplacementId) ? _emplacementId : null,
                  decoration: const InputDecoration(labelText: 'Emplacement constaté'),
                  items: [for (final item in _places) DropdownMenuItem(value: item.id, child: Text(item.label))],
                  onChanged: _places.isEmpty ? null : (value) => setState(() => _emplacementId = value),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _commentaire,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Commentaire'),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: _saving ? null : _save,
                  child: Text(_saving ? 'Enregistrement…' : 'Enregistrer le constat'),
                ),
              ],
            ),
    );
  }
}
