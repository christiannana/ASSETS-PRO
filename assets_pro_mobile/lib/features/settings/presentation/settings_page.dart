import 'package:flutter/material.dart';

import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/settings/locked_place.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/form/form_section.dart';
import '../../../core/widgets/form/picker_field.dart';
import '../../../core/widgets/request_error_dialog.dart';

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  final _store = LockedPlaceStore();
  List<NamedRef> _sites = const [];
  List<NamedRef> _zones = const [];
  List<NamedRef> _places = const [];
  String? _siteId;
  String? _zoneId;
  String? _emplacementId;
  LockedPlace? _saved;
  var _loading = true;
  var _loadingZones = false;
  var _loadingPlaces = false;
  var _saving = false;
  var _submitted = false;

  String? _placeError(String level) {
    if (!_submitted || _emplacementId != null) return null;
    final missing = _siteId == null
        ? 'site'
        : (_zoneId == null ? 'zone' : 'emplacement');
    if (missing != level) return null;
    return level == 'emplacement'
        ? 'Choisissez l’emplacement à verrouiller.'
        : 'Choisissez d’abord le $level.';
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  Future<void> _load() async {
    try {
      final api = AppScope.of(context).api;
      final saved = await _store.read();
      if (!mounted) return;
      final sites = await api.sites();
      if (!mounted) return;
      final onlySite = sites.length == 1 ? sites.first.id : null;
      final siteId = saved?.siteId ?? onlySite;
      var zones = const <NamedRef>[];
      var places = const <NamedRef>[];
      if (siteId != null) {
        zones = await api.zones(siteId);
        if (!mounted) return;
        if (saved != null && saved.siteId == siteId) {
          places = await api.places(saved.zoneId);
          if (!mounted) return;
        }
      }
      setState(() {
        _saved = saved;
        _sites = _withCurrent(sites, saved?.siteId, saved?.siteLabel);
        _zones = _withCurrent(zones, saved?.zoneId, saved?.zoneLabel);
        _places = _withCurrent(
          places,
          saved?.emplacementId,
          saved?.emplacementLabel,
        );
        _siteId = siteId;
        _zoneId = saved != null && saved.siteId == siteId ? saved.zoneId : null;
        _emplacementId = saved != null && saved.siteId == siteId
            ? saved.emplacementId
            : null;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _loading = false);
      await presentRequestError(context, error);
    }
  }

  Future<void> _onSite(String id) async {
    setState(() {
      _siteId = id;
      _zoneId = null;
      _emplacementId = null;
      _zones = const [];
      _places = const [];
      _loadingZones = true;
    });
    try {
      final zones = await AppScope.of(context).api.zones(id);
      if (!mounted || _siteId != id) return;
      setState(() {
        _zones = zones;
        _loadingZones = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _loadingZones = false);
      await presentRequestError(context, error);
    }
  }

  Future<void> _onZone(String id) async {
    setState(() {
      _zoneId = id;
      _emplacementId = null;
      _places = const [];
      _loadingPlaces = true;
    });
    try {
      final places = await AppScope.of(context).api.places(id);
      if (!mounted || _zoneId != id) return;
      setState(() {
        _places = places;
        _loadingPlaces = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _loadingPlaces = false);
      await presentRequestError(context, error);
    }
  }

  Future<void> _save() async {
    setState(() => _submitted = true);
    final site = _find(_sites, _siteId);
    final zone = _find(_zones, _zoneId);
    final place = _find(_places, _emplacementId);
    if (site == null || zone == null || place == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: const Text('Enregistrer ce verrouillage ?'),
          content: Text(
            'Les prochains constats proposeront ${place.label}, dans ${zone.label} (${site.label}).',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Annuler'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Enregistrer'),
            ),
          ],
        );
      },
    );
    if (confirmed != true || !mounted) return;
    setState(() => _saving = true);
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    await _store.save(
      LockedPlace(
        siteId: site.id,
        siteLabel: site.label,
        zoneId: zone.id,
        zoneLabel: zone.label,
        emplacementId: place.id,
        emplacementLabel: place.label,
      ),
    );
    if (!mounted) return;
    messenger.showSnackBar(
      const SnackBar(content: Text('Emplacement verrouillé sur cet appareil.')),
    );
    navigator.pop();
  }

  Future<void> _clear() async {
    await _store.clear();
    if (!mounted) return;
    setState(() {
      _saved = null;
      _zoneId = null;
      _emplacementId = null;
      _places = const [];
      _submitted = false;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Le verrouillage a été retiré.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(title: const Text('Paramètres Zone')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
              children: [
                // const _LockNote(),
                if (_saved != null) ...[
                  const SizedBox(height: 16),
                  _CurrentLock(place: _saved!, onClear: _clear),
                ],
                const SizedBox(height: 16),
                FormSectionCard(
                  title: 'Emplacement verrouillé',
                  subtitle:
                      'Choisissez la zone, puis l’emplacement utilisé pour les prochains constats.',
                  children: [
                    PickerField(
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
              ],
            ),
      bottomNavigationBar: _loading
          ? null
          : FormActionBar(
              label: _saving ? 'Enregistrement…' : 'Enregistrer',
              icon: Icons.lock_outline,
              busy: _saving,
              onPressed: _saving ? null : _save,
            ),
    );
  }
}

NamedRef? _find(List<NamedRef> options, String? id) {
  for (final option in options) {
    if (option.id == id) return option;
  }
  return null;
}

List<NamedRef> _withCurrent(List<NamedRef> options, String? id, String? label) {
  if (id == null || options.any((option) => option.id == id)) return options;
  if (label == null || label.isEmpty) return options;
  return [NamedRef(id: id, label: label), ...options];
}

class _LockNote extends StatelessWidget {
  const _LockNote();

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.secondary50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.secondary100),
      ),
      child: const Padding(
        padding: EdgeInsets.all(14),
        child: Text(
          'Le site, la zone et l’emplacement enregistrés ici remplissent automatiquement chaque nouveau constat. Vous pouvez encore les modifier pour un bien en particulier.',
          style: TextStyle(
            color: AppColors.primary900,
            height: 1.4,
            fontSize: 14,
          ),
        ),
      ),
    );
  }
}

class _CurrentLock extends StatelessWidget {
  const _CurrentLock({required this.place, required this.onClear});

  final LockedPlace place;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surfaceCard,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.line),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 8, 8),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.only(top: 2),
              child: Icon(Icons.lock, color: AppColors.secondary700, size: 20),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Verrouillage actif',
                    style: TextStyle(
                      color: AppColors.success,
                      fontWeight: FontWeight.w700,
                      fontSize: 15,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    place.emplacementLabel,
                    style: const TextStyle(
                      color: Colors.black,
                      fontWeight: FontWeight.w900,
                      fontSize: 16,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${place.siteLabel} · ${place.zoneLabel}',
                    style: const TextStyle(
                      color: AppColors.inkMuted,
                      height: 1.3,
                    ),
                  ),
                ],
              ),
            ),
            TextButton(onPressed: onClear, child: const Text('Retirer')),
          ],
        ),
      ),
    );
  }
}
