import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/app_scope.dart';
import '../../../core/routing/app_routes.dart';
import '../../../core/session/session_scope.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../inventory/domain/asset_labels.dart';
import '../../inventory/domain/formats.dart';
import '../../inventory/domain/inventoried_asset.dart';
import '../../inventory/presentation/inventory_form_page.dart';

class MainMenuPage extends StatelessWidget {
  const MainMenuPage({super.key});

  Future<void> _confirmSignOut(BuildContext context) async {
    final session = SessionScope.read(context);
    final navigator = Navigator.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: const Text('Se déconnecter ?'),
          content: const Text(
            "Vous revenez à l'écran de connexion. Les biens inventoriés restent sur cet appareil.",
          ),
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
    session.signOut();
    navigator.pushNamedAndRemoveUntil(AppRoutes.login, (route) => false);
  }

  Future<void> _scan(BuildContext context) async {
    final code = await AppScope.of(context).scanBarcode(context);
    if (code == null || code.trim().isEmpty || !context.mounted) return;
    final existing = AppScope.of(context).store.findByBarcode(code);
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => InventoryFormPage(barcode: code.trim(), existing: existing),
      ),
    );
  }

  void _openAsset(BuildContext context, InventoriedAsset asset) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => InventoryFormPage(barcode: asset.codeBarre, existing: asset),
      ),
    );
  }

  void _openAlerts(BuildContext pageContext, List<InventoriedAsset> alerts) {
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
                    'Aucune alerte. Les biens inventoriés ne sont pas signalés défectueux ou hors service.',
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
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                      ),
                    ),
                    for (final asset in alerts)
                      ListTile(
                        title: Text(asset.designation),
                        subtitle: Text(labelOf(conditionLabels, asset.etat)),
                        onTap: () {
                          Navigator.of(sheetContext).pop();
                          _openAsset(pageContext, asset);
                        },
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
    final store = AppScope.of(context).store;

    return ListenableBuilder(
      listenable: store,
      builder: (context, _) {
        final stats = store.stats();
        final alerts = store.toReview;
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
            onPressed: () => _scan(context),
            backgroundColor: AppColors.primary500,
            foregroundColor: Colors.white,
            icon: const Icon(Icons.qr_code_2),
            label: const Text('Nouveau Scan'),
          ),
          floatingActionButtonLocation: FloatingActionButtonLocation.endFloat,
          body: store.ready
              ? ListView(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                  children: [
                    Text('Bonjour, $name', style: Theme.of(context).textTheme.headlineSmall),
                    const SizedBox(height: 4),
                    Text(
                      "Point de l'inventaire sur cet appareil.",
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: AppColors.inkMuted,
                      ),
                    ),
                    const SizedBox(height: 16),
                    _StatsCard(stats: stats),
                    const SizedBox(height: 20),
                    _ListHeader(count: store.items.length),
                    const SizedBox(height: 10),
                    if (store.error != null)
                      Text(store.error!, style: const TextStyle(color: AppColors.danger))
                    else if (store.items.isEmpty)
                      const _EmptyInventory()
                    else
                      for (final asset in store.items) ...[
                        _AssetTile(asset: asset, onTap: () => _openAsset(context, asset)),
                        const SizedBox(height: 8),
                      ],
                  ],
                )
              : const Center(child: CircularProgressIndicator()),
        );
      },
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
                  child: const Icon(Icons.notifications_active, color: AppColors.primary500),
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
  const _StatsCard({required this.stats});

  final InventoryStats stats;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surfaceCard,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppColors.line),
        boxShadow: const [
          BoxShadow(color: AppColors.cardShadow, blurRadius: 2, offset: Offset(0, 1)),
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
                _Stat(valueKey: const Key('stat-total'), value: stats.total, label: 'Inventoriés'),
                _Stat(valueKey: const Key('stat-today'), value: stats.today, label: "Aujourd'hui"),
                _Stat(
                  valueKey: const Key('stat-service'),
                  value: stats.enService,
                  label: 'En service',
                ),
                _Stat(
                  valueKey: const Key('stat-review'),
                  value: stats.aRevoir,
                  label: 'À revoir',
                  emphasize: stats.aRevoir > 0,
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
            style: const TextStyle(fontSize: 12, color: AppColors.inkMuted, height: 1.2),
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
            color: AppColors.primary50,
            borderRadius: BorderRadius.circular(99),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            child: Text(
              '$count',
              style: const TextStyle(
                color: AppColors.primary800,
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
              style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink),
            ),
            SizedBox(height: 4),
            Text(
              'Utilisez Nouveau Scan pour lire un code et ouvrir la fiche.',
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
  const _AssetTile({required this.asset, required this.onTap});

  final InventoriedAsset asset;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final review = needsReview(asset.etat);
    return Material(
      color: AppColors.surfaceCard,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: AppColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('asset-${asset.codeBarre}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          child: Row(
            children: [
              _AssetLeading(asset: asset, review: review),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      asset.designation,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${asset.codeBarre} · ${asset.emplacementLibelle}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: AppColors.inkMuted, fontSize: 13),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      formatTimestamp(asset.updatedAt),
                      style: const TextStyle(color: AppColors.inkMuted, fontSize: 12),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  _Tag(
                    label: labelOf(conditionLabels, asset.etat),
                    color: review ? AppColors.danger : AppColors.success,
                  ),
                  const SizedBox(height: 6),
                  const Icon(Icons.chevron_right, color: AppColors.inkMuted, size: 20),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AssetLeading extends StatelessWidget {
  const _AssetLeading({required this.asset, required this.review});

  final InventoriedAsset asset;
  final bool review;

  @override
  Widget build(BuildContext context) {
    final photo = asset.photos.isEmpty ? null : asset.photos.first;
    final placeholder = DecoratedBox(
      decoration: BoxDecoration(
        color: review ? const Color(0xFFFDF2F4) : AppColors.primary50,
        borderRadius: BorderRadius.circular(8),
      ),
      child: SizedBox(
        width: 64,
        height: 64,
        child: Icon(
          Icons.inventory_2_outlined,
          color: review ? AppColors.danger : AppColors.primary500,
          size: 22,
        ),
      ),
    );
    if (photo == null) return placeholder;
    return Stack(
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: Image.file(
            File(photo),
            key: Key('asset-photo-${asset.codeBarre}'),
            width: 64,
            height: 64,
            fit: BoxFit.cover,
            errorBuilder: (context, error, stack) => placeholder,
          ),
        ),
        if (asset.photos.length > 1)
          Positioned(
            right: 4,
            bottom: 4,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: const Color(0xCC1B2430),
                borderRadius: BorderRadius.circular(99),
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                child: Text(
                  '${asset.photos.length}',
                  style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w600),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag({required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        child: Text(
          label,
          style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }
}
