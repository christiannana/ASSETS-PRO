import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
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
import '../../inventory/presentation/already_inventoried_dialog.dart';
import '../../inventory/presentation/inventory_constat_page.dart';
import '../../account/presentation/account_page.dart';
import '../../settings/presentation/settings_page.dart';
import 'notifications_page.dart';

const _maxHomeEntries = 20;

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
    const buttonBackground = Color(0xFFF2F4F7);
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (context) {
        Widget action({
          required IconData icon,
          required String title,
          required String subtitle,
          required String value,
        }) {
          return Material(
            color: buttonBackground,
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: AppColors.primary200),
            ),
            child: ListTile(
              leading: Icon(icon, color: AppColors.primary500),
              title: Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  color: AppColors.ink,
                  fontSize: 16,
                ),
              ),
              subtitle: Text(
                subtitle,
                style: const TextStyle(color: AppColors.inkMuted, height: 1.3),
              ),
              onTap: () => Navigator.of(context).pop(value),
            ),
          );
        }

        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 48),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                action(
                  icon: Icons.library_add,
                  title: 'Créer un bien',
                  subtitle: 'L’enregistrer dans le patrimoine',
                  value: 'create',
                ),
                const SizedBox(height: 20),
                action(
                  icon: Icons.qr_code_scanner,
                  title: 'Scanner un code-barres',
                  subtitle: 'Inventorier un bien, ou le créer s’il est inconnu',
                  value: 'scan',
                ),
              ],
            ),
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
    final api = AppScope.of(context).api;
    final navigator = Navigator.of(context);
    final check = DialogRoute<void>(
      context: context,
      barrierDismissible: false,
      barrierColor: const Color(0x8015273C),
      builder: (context) => const PopScope(
        canPop: false,
        child: _ScanCheckDialog(),
      ),
    );
    unawaited(navigator.push(check));
    void closeCheck() {
      if (navigator.mounted && check.isActive) navigator.removeRoute(check);
    }

    try {
      final asset = await api.scan(code.trim());
      if (!mounted) {
        closeCheck();
        return;
      }
      final prior = asset == null ? null : await api.priorInventory(asset.id);
      if (!mounted) {
        closeCheck();
        return;
      }
      closeCheck();
      if (asset != null && prior != null) {
        await notifyAlreadyInventoried(
          context,
          designation: asset.designation,
          code: asset.codeBien,
          at: prior.at,
          author: prior.author,
        );
        return;
      }
      final saved = await navigator.push<bool>(
        MaterialPageRoute(
          builder: (_) => asset == null
              ? AssetCreatePage(scannedCode: code.trim())
              : InventoryConstatPage(asset: asset),
        ),
      );
      if (saved == true && mounted) _load();
    } catch (error) {
      closeCheck();
      if (!mounted) return;
      await presentRequestError(context, error);
    }
  }

  Future<void> _openEntry(HomeEntry entry) async {
    final Widget page;
    if (entry.kind == 'Inventorié') {
      final bienId = entry.bienId;
      if (bienId == null) return;
      page = InventoryConstatPage(
        inventoryId: entry.id,
        existingPhotoUrl: entry.photoUrl,
        initialComment: entry.commentaire,
        asset: ScannedAsset(
          id: bienId,
          codeBien: entry.subtitle,
          designation: entry.title,
          etat: entry.etat ?? 'BON',
          siteId: entry.siteId,
          siteLabel: entry.siteLabel,
          zoneId: entry.zoneId,
          zoneLabel: entry.zoneLabel,
          emplacementId: entry.emplacementId,
          emplacementLabel: entry.emplacementLabel,
        ),
      );
    } else {
      page = AssetCreatePage(editing: entry);
    }
    final saved = await Navigator.of(
      context,
    ).push<bool>(MaterialPageRoute<bool>(builder: (_) => page));
    if (saved == true && mounted) _load();
  }

  void _openAlerts(BuildContext pageContext, List<HomeEntry> alerts) {
    Navigator.of(pageContext).push(
      MaterialPageRoute<void>(
        builder: (context) => NotificationsPage(alerts: alerts),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final name = SessionScope.of(context).displayName;
    if (name == null) {
      return const ColoredBox(color: AppColors.surfacePage);
    }
    final shown = _entries.length > _maxHomeEntries
        ? _entries.sublist(0, _maxHomeEntries)
        : _entries;
    final today = DateTime.now();
    final todayCount = shown.where((entry) {
      final at = entry.at.toLocal();
      return at.year == today.year &&
          at.month == today.month &&
          at.day == today.day;
    }).length;
    final inService = shown
        .where((entry) => entry.kind == 'Créé' && !entry.review)
        .length;
    final alerts = shown.where((entry) => entry.review).toList();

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
            if (value == 'settings') {
              Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const SettingsPage()),
              );
            } else if (value == 'account') {
              Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const AccountPage()),
              );
            } else if (value == 'logout') {
              _confirmSignOut(context);
            }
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
              child: ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                physics: const AlwaysScrollableScrollPhysics(),
                itemCount: shown.isEmpty || _error != null
                    ? 1
                    : shown.length + 1,
                itemBuilder: (context, index) {
                  if (index == 0) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          'Bonjour, $name',
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Vos biens créés et vos constats d’inventaire.',
                          style: Theme.of(context).textTheme.bodyMedium
                              ?.copyWith(color: AppColors.inkMuted),
                        ),
                        const SizedBox(height: 16),
                        _StatsCard(
                          total: shown.length,
                          today: todayCount,
                          enService: inService,
                          aRevoir: alerts.length,
                        ),
                        const SizedBox(height: 20),
                        _ListHeader(count: shown.length),
                        const SizedBox(height: 10),
                        if (_error != null)
                          Text(
                            _error!,
                            style: const TextStyle(color: AppColors.danger),
                          )
                        else if (shown.isEmpty)
                          const _EmptyInventory(),
                      ],
                    );
                  }
                  final entry = shown[index - 1];
                  return Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: _AssetTile(
                      entry: entry,
                      onTap: () => _openEntry(entry),
                    ),
                  );
                },
              ),
            ),
    );
  }
}

class _ScanCheckDialog extends StatelessWidget {
  const _ScanCheckDialog();

  @override
  Widget build(BuildContext context) {
    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 64, vertical: 24),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: 260),
        child: Padding(
          padding: EdgeInsets.fromLTRB(20, 22, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 36,
                height: 36,
                child: CircularProgressIndicator(
                  strokeWidth: 3,
                  color: AppColors.secondary500,
                  backgroundColor: AppColors.secondary100,
                ),
              ),
              SizedBox(height: 16),
              Text(
                'Vérification',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.primary900,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  height: 1.2,
                ),
              ),
              SizedBox(height: 6),
              Text(
                'Contrôle du code et du constat en cours.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.inkMuted,
                  fontSize: 13,
                  height: 1.35,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MenuEntry extends StatelessWidget {
  const _MenuEntry({required this.icon, required this.label, this.color});

  final IconData icon;
  final String label;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final tone = color ?? AppColors.ink;
    return Row(
      children: [
        Icon(icon, size: 20, color: tone),
        const SizedBox(width: 12),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.fade,
            softWrap: false,
            style: TextStyle(color: tone, fontWeight: FontWeight.w600),
          ),
        ),
      ],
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
                fontSize: 20,
                fontWeight: FontWeight.w900,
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
                icon: const Icon(Icons.apps, color: AppColors.ink),
                onSelected: onMore,
                itemBuilder: (context) => const [
                  PopupMenuItem(
                    value: 'settings',
                    child: _MenuEntry(icon: Icons.tune, label: 'Paramètres'),
                  ),
                  PopupMenuItem(
                    value: 'account',
                    child: _MenuEntry(
                      icon: Icons.person_outline,
                      label: 'Mon compte',
                    ),
                  ),
                  PopupMenuDivider(),
                  PopupMenuItem(
                    value: 'logout',
                    child: _MenuEntry(
                      icon: Icons.logout,
                      label: 'Se déconnecter',
                      color: AppColors.danger,
                    ),
                  ),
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
            blurRadius: 1,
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
                color: AppColors.success,
                fontWeight: FontWeight.w700,
                fontSize: 16,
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
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: AppColors.success,
              fontWeight: FontWeight.w700,
            ),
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
  const _AssetTile({required this.entry, required this.onTap});

  final HomeEntry entry;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surfaceCard,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: AppColors.line),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          child: Row(
            children: [
              _EntryPhoto(entry: entry),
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
              const Icon(Icons.chevron_right, color: AppColors.inkMuted),
            ],
          ),
        ),
      ),
    );
  }
}

class _EntryPhoto extends StatelessWidget {
  const _EntryPhoto({required this.entry});

  final HomeEntry entry;

  @override
  Widget build(BuildContext context) {
    final photo = entry.photoUrl;
    if (photo == null || photo.isEmpty) return _fallback();
    final cachePx = (64 * MediaQuery.devicePixelRatioOf(context)).ceil();
    return ClipRRect(
      borderRadius: BorderRadius.circular(8),
      child: CachedNetworkImage(
        imageUrl: photo,
        width: 64,
        height: 64,
        fit: BoxFit.cover,
        memCacheWidth: cachePx,
        memCacheHeight: cachePx,
        fadeInDuration: const Duration(milliseconds: 160),
        fadeOutDuration: const Duration(milliseconds: 80),
        placeholderFadeInDuration: Duration.zero,
        placeholder: (context, url) => _fallback(),
        errorWidget: (context, url, error) => _fallback(),
      ),
    );
  }

  Widget _fallback() {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: entry.review ? const Color(0xFFFDF2F4) : AppColors.primary50,
        borderRadius: BorderRadius.circular(8),
      ),
      child: SizedBox(
        width: 64,
        height: 64,
        child: Icon(
          entry.kind == 'Inventorié'
              ? Icons.fact_check_outlined
              : Icons.inventory_2_outlined,
          color: entry.review ? AppColors.danger : AppColors.primary500,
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
