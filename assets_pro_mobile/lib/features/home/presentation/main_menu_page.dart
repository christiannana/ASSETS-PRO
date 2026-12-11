import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/routing/app_routes.dart';
import '../../../core/session/session_scope.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../core/widgets/request_error_dialog.dart';
import '../../assets/presentation/asset_create_page.dart';
import '../../inventory/domain/formats.dart';
import '../../inventory/presentation/inventory_constat_page.dart';

class MainMenuPage extends StatefulWidget {
  const MainMenuPage({super.key});

  @override
  State<MainMenuPage> createState() => _MainMenuPageState();
}

class _MainMenuPageState extends State<MainMenuPage> {
  List<HomeEntry> _entries = const [];
  var _loading = true;
  String? _error;

  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  Future<void> _load() async {
    final userId = SessionScope.read(context).userId;
    if (userId == null) {
      setState(() => _loading = false);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final entries = await AppScope.of(context).api.home(userId);
      if (!mounted) return;
      setState(() {
        _entries = entries;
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

  Future<void> _confirmSignOut(BuildContext context) async {
    final session = SessionScope.read(context);
    final navigator = Navigator.of(context);
    final api = AppScope.of(context).api;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: const Text('Se déconnecter ?'),
          content: const Text('Vous revenez à l’écran de connexion.'),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Annuler'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Se déconnecter'),
            ),
          ],
        );
      },
    );
    if (confirmed != true) return;
    await api.logout();
    session.signOut();
    navigator.pushNamedAndRemoveUntil(AppRoutes.login, (route) => false);
  }

  Future<void> _chooseAction() async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: AppColors.surfaceCard,
      builder: (context) {
        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(
                  Icons.add_box_outlined,
                  color: AppColors.primary500,
                ),
                title: const Text('Créer un bien'),
                subtitle: const Text('L’enregistrer dans le patrimoine'),
                onTap: () => Navigator.of(context).pop('create'),
              ),
              ListTile(
                leading: const Icon(
                  Icons.qr_code_2,
                  color: AppColors.primary500,
                ),
                title: const Text('Scanner un code-barres'),
                subtitle: const Text(
                  'Inventorier un bien, ou le créer s’il est inconnu',
                ),
                onTap: () => Navigator.of(context).pop('scan'),
              ),
              const SizedBox(height: 8),
            ],
          ),
        );
      },
    );
    if (!mounted || choice == null) return;
    if (choice == 'create') {
      final saved = await Navigator.of(
        context,
      ).push<bool>(MaterialPageRoute(builder: (_) => const AssetCreatePage()));
      if (saved == true) _load();
      return;
    }
    final code = await AppScope.of(context).scanBarcode(context);
    if (code == null || code.trim().isEmpty || !mounted) return;
    try {
      final asset = await AppScope.of(context).api.scan(code.trim());
      if (!mounted) return;
      final saved = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => asset == null
              ? AssetCreatePage(scannedCode: code.trim())
              : InventoryConstatPage(asset: asset),
        ),
      );
      if (saved == true) _load();
    } catch (error) {
      if (!mounted) return;
      await presentRequestError(context, error);
    }
  }

  void _openAlerts(BuildContext pageContext, List<HomeEntry> alerts) {
    showModalBottomSheet<void>(
      context: pageContext,
      showDragHandle: true,
      backgroundColor: AppColors.surfaceCard,
      builder: (sheetContext) {
        return SafeArea(
          child: alerts.isEmpty
              ? const Padding(
                  padding: EdgeInsets.fromLTRB(24, 8, 24, 28),
                  child: Text(
                    'Aucune alerte. Les biens défectueux ou hors service apparaissent ici.',
                    style: TextStyle(color: AppColors.ink, height: 1.4),
                  ),
                )
              : ListView(
                  shrinkWrap: true,
                  children: [
                    const Padding(
                      padding: EdgeInsets.fromLTRB(20, 0, 20, 8),
                      child: Text(
                        'Biens à revoir',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    for (final entry in alerts)
                      ListTile(
                        title: Text(entry.title),
                        subtitle: Text(entry.subtitle),
                        onTap: () => Navigator.of(sheetContext).pop(),
                      ),
                  ],
                ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final name = SessionScope.of(context).displayName;
    if (name == null) {
      return const ColoredBox(color: AppColors.surfacePage);
    }
    final today = DateTime.now();
    final todayCount = _entries.where((entry) {
      final at = entry.at.toLocal();
      return at.year == today.year &&
          at.month == today.month &&
          at.day == today.day;
    }).length;
    final inService = _entries
        .where((entry) => entry.kind == 'Créé' && !entry.review)
        .length;
    final alerts = _entries.where((entry) => entry.review).toList();

    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(
        automaticallyImplyLeading: false,
        titleSpacing: 0,
        toolbarHeight: 56,
        title: _HomeBarTitle(
          alertCount: alerts.length,
          onAlerts: () => _openAlerts(context, alerts),
          onMore: (value) {
            if (value == 'logout') _confirmSignOut(context);
          },
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, thickness: 1, color: AppColors.line),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('new-scan'),
        onPressed: _chooseAction,
        backgroundColor: AppColors.primary500,
        foregroundColor: Colors.white,
        icon: const Icon(Icons.qr_code_2),
        label: const Text('Nouveau Scan'),
      ),
      floatingActionButtonLocation: FloatingActionButtonLocation.endFloat,
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                children: [
                  Text(
                    'Bonjour, $name',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Vos biens créés et vos constats d’inventaire.',
                    style: Theme.of(
                      context,
                    ).textTheme.bodyMedium?.copyWith(color: AppColors.inkMuted),
                  ),
                  const SizedBox(height: 16),
                  _StatsCard(
                    total: _entries.length,
                    today: todayCount,
                    enService: inService,
                    aRevoir: alerts.length,
                  ),
                  const SizedBox(height: 20),
                  _ListHeader(count: _entries.length),
                  const SizedBox(height: 10),
                  if (_error != null)
                    Text(
                      _error!,
                      style: const TextStyle(color: AppColors.danger),
                    )
                  else if (_entries.isEmpty)
                    const _EmptyInventory()
                  else
                    for (final entry in _entries) ...[
                      _AssetTile(entry: entry),
                      const SizedBox(height: 8),
                    ],
                ],
              ),
            ),
    );
  }
}

class _HomeBarTitle extends StatelessWidget {
  const _HomeBarTitle({
    required this.alertCount,
    required this.onAlerts,
    required this.onMore,
  });

  final int alertCount;
  final VoidCallback onAlerts;
  final ValueChanged<String> onMore;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 56,
      child: Stack(
        alignment: Alignment.center,
        children: [
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 108),
            child: Text(
              'ASSETS PRO',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.primary900,
                fontSize: 16,
                fontWeight: FontWeight.w600,
                letterSpacing: 0.4,
              ),
            ),
          ),
          Row(
            children: [
              const SizedBox(width: 12),
              const BrandLogo(size: 32),
              const Spacer(),
              IconButton(
                key: const Key('app-bar-notifications'),
                tooltip: 'Notifications',
                onPressed: onAlerts,
                icon: Badge(
                  isLabelVisible: alertCount > 0,
                  backgroundColor: AppColors.danger,
                  label: Text('$alertCount'),
                  child: const Icon(
                    Icons.notifications_active,
                    color: AppColors.primary500,
                  ),
                ),
              ),
              PopupMenuButton<String>(
                key: const Key('app-bar-more'),
                tooltip: 'Autres actions',
                icon: const Icon(Icons.more_vert, color: AppColors.ink),
                onSelected: onMore,
                itemBuilder: (context) => const [
                  PopupMenuItem(value: 'logout', child: Text('Se déconnecter')),
                ],
              ),
              const SizedBox(width: 4),
            ],
          ),
        ],
      ),
    );
  }
}

class _StatsCard extends StatelessWidget {
  const _StatsCard({
    required this.total,
    required this.today,
    required this.enService,
    required this.aRevoir,
  });

  final int total;
  final int today;
  final int enService;
  final int aRevoir;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surfaceCard,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppColors.line),
        boxShadow: const [
          BoxShadow(
            color: AppColors.cardShadow,
            blurRadius: 2,
            offset: Offset(0, 1),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
            decoration: const BoxDecoration(
              color: AppColors.primary50,
              borderRadius: BorderRadius.vertical(top: Radius.circular(7)),
            ),
            child: const Text(
              "Activité de l'agent",
              style: TextStyle(
                color: AppColors.primary900,
                fontWeight: FontWeight.w600,
                fontSize: 15,
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 12, 8, 14),
            child: Row(
              children: [
                _Stat(
                  valueKey: const Key('stat-total'),
                  value: total,
                  label: 'Inventoriés',
                ),
                _Stat(
                  valueKey: const Key('stat-today'),
                  value: today,
                  label: "Aujourd'hui",
                ),
                _Stat(
                  valueKey: const Key('stat-service'),
                  value: enService,
                  label: 'En service',
                ),
                _Stat(
                  valueKey: const Key('stat-review'),
                  value: aRevoir,
                  label: 'À revoir',
                  emphasize: aRevoir > 0,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({
    required this.valueKey,
    required this.value,
    required this.label,
    this.emphasize = false,
  });

  final Key valueKey;
  final int value;
  final String label;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        children: [
          Text(
            '$value',
            key: valueKey,
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w600,
              color: emphasize ? AppColors.danger : AppColors.primary900,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.inkMuted,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}

class _ListHeader extends StatelessWidget {
  const _ListHeader({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            'Biens inventoriés',
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ),
        DecoratedBox(
          decoration: BoxDecoration(
            color: AppColors.secondary50,
            borderRadius: BorderRadius.circular(99),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            child: Text(
              '$count',
              style: const TextStyle(
                color: AppColors.secondary700,
                fontWeight: FontWeight.w600,
                fontSize: 12,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _EmptyInventory extends StatelessWidget {
  const _EmptyInventory();

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surfaceCard,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppColors.line),
      ),
      child: const Padding(
        padding: EdgeInsets.symmetric(horizontal: 20, vertical: 28),
        child: Column(
          children: [
            Icon(Icons.qr_code_2, color: AppColors.primary500, size: 28),
            SizedBox(height: 10),
            Text(
              'Aucun bien inventorié pour le moment.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: AppColors.ink,
              ),
            ),
            SizedBox(height: 4),
            Text(
              'Utilisez Nouveau Scan pour créer un bien ou inventorier un code.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.inkMuted, height: 1.4),
            ),
          ],
        ),
      ),
    );
  }
}

class _AssetTile extends StatelessWidget {
  const _AssetTile({required this.entry});

  final HomeEntry entry;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surfaceCard,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: AppColors.line),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        child: Row(
          children: [
            DecoratedBox(
              decoration: BoxDecoration(
                color: entry.review
                    ? const Color(0xFFFDF2F4)
                    : AppColors.primary50,
                borderRadius: BorderRadius.circular(8),
              ),
              child: SizedBox(
                width: 48,
                height: 48,
                child: Icon(
                  entry.kind == 'Inventorié'
                      ? Icons.fact_check_outlined
                      : Icons.inventory_2_outlined,
                  color: entry.review ? AppColors.danger : AppColors.primary500,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    entry.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    entry.subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.inkMuted,
                      fontSize: 13,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    formatTimestamp(entry.at),
                    style: const TextStyle(
                      color: AppColors.inkMuted,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            _Tag(
              label: entry.kind,
              foreground: entry.kind == 'Inventorié'
                  ? AppColors.secondary700
                  : AppColors.success,
              background: entry.kind == 'Inventorié'
                  ? AppColors.secondary50
                  : AppColors.success.withValues(alpha: 0.12),
            ),
          ],
        ),
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag({
    required this.label,
    required this.foreground,
    required this.background,
  });

  final String label;
  final Color foreground;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(99),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        child: Text(
          label,
          style: TextStyle(
            color: foreground,
            fontSize: 11,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}
