import 'package:flutter/material.dart';

import '../../../core/api/api_models.dart';
import '../../../core/theme/app_colors.dart';
import '../../inventory/domain/formats.dart';

/// Full-screen list of assets that need attention.
class NotificationsPage extends StatelessWidget {
  const NotificationsPage({required this.alerts, super.key});

  final List<HomeEntry> alerts;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(
        title: const Text('Notifications'),
      ),
      body: alerts.isEmpty
          ? const Center(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: 32),
                child: Text(
                  'Aucune notification. Les biens défectueux ou hors service apparaissent ici.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.ink, height: 1.4),
                ),
              ),
            )
          : ListView.separated(
              itemCount: alerts.length,
              separatorBuilder: (context, index) =>
                  const Divider(height: 1, color: AppColors.line),
              itemBuilder: (context, index) {
                final alert = alerts[index];
                return ListTile(
                  leading: const Icon(
                    Icons.notifications_active,
                    color: AppColors.danger,
                  ),
                  title: Text(alert.title),
                  subtitle: Text(
                    '${alert.subtitle}\n${formatTimestamp(alert.at)}',
                  ),
                  isThreeLine: true,
                );
              },
            ),
    );
  }
}
