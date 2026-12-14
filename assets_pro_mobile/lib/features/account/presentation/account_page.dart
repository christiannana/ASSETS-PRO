import 'package:flutter/material.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/api/api_models.dart';
import '../../../core/app_scope.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/request_error_dialog.dart';
import '../../inventory/domain/formats.dart';

class AccountPage extends StatefulWidget {
  const AccountPage({super.key});

  @override
  State<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends State<AccountPage> {
  AccountProfile? _profile;
  var _loading = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  Future<void> _load() async {
    try {
      final profile = await AppScope.of(context).api.profile();
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _loading = false);
      final failure = error is ApiException ? error : ApiException.unexpected;
      await presentRequestError(context, failure);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = _profile;
    return Scaffold(
      backgroundColor: AppColors.surfacePage,
      appBar: AppBar(title: const Text('Mon compte')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : profile == null
          ? const Center(child: Text('Le profil n’a pas pu être chargé.'))
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                _IdentityHeader(profile: profile),
                const SizedBox(height: 20),
                _InfoCard(
                  title: 'Identité',
                  rows: [
                    _InfoRow('Matricule', profile.matricule ?? 'Non renseigné'),
                    _InfoRow('E-mail', profile.email),
                    _InfoRow('Téléphone', profile.telephone ?? 'Non renseigné'),
                    _InfoRow(
                      'Dernière connexion',
                      profile.derniereConnexion == null
                          ? 'Jamais connecté'
                          : formatTimestamp(profile.derniereConnexion!),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                _InfoCard(
                  title: 'Rôles',
                  chips: profile.roles.isEmpty
                      ? const ['Aucun rôle']
                      : profile.roles,
                ),
                const SizedBox(height: 16),
                _InfoCard(
                  title: 'Sites',
                  chips: profile.tousLesSites
                      ? const ['Tous les sites']
                      : (profile.sites.isEmpty
                            ? const ['Aucun site']
                            : profile.sites),
                ),
              ],
            ),
    );
  }
}

class _IdentityHeader extends StatelessWidget {
  const _IdentityHeader({required this.profile});

  final AccountProfile profile;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        DecoratedBox(
          decoration: const BoxDecoration(
            color: AppColors.primary500,
            shape: BoxShape.circle,
          ),
          child: SizedBox(
            width: 84,
            height: 84,
            child: Center(
              child: Text(
                profile.initials,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 28,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 14),
        Text(
          profile.displayName,
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: AppColors.primary900,
            fontSize: 22,
            fontWeight: FontWeight.w800,
            height: 1.2,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          profile.email,
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.inkMuted, fontSize: 15),
        ),
        const SizedBox(height: 10),
        DecoratedBox(
          decoration: BoxDecoration(
            color: profile.actif
                ? const Color(0xFFE3F4EC)
                : AppColors.dangerSurface,
            borderRadius: BorderRadius.circular(99),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            child: Text(
              profile.actif ? 'Compte actif' : 'Compte inactif',
              style: TextStyle(
                color: profile.actif ? AppColors.success : AppColors.danger,
                fontWeight: FontWeight.w700,
                fontSize: 13,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _InfoRow {
  const _InfoRow(this.label, this.value);

  final String label;
  final String value;
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.title, this.rows = const [], this.chips});

  final String title;
  final List<_InfoRow> rows;
  final List<String>? chips;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surfaceCard,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.line),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(
                color: AppColors.success,
                fontSize: 16,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 12),
            if (chips != null)
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final chip in chips!)
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: AppColors.primary50,
                        borderRadius: BorderRadius.circular(99),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        child: Text(
                          chip,
                          style: const TextStyle(
                            color: AppColors.primary900,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                ],
              )
            else
              for (var index = 0; index < rows.length; index++) ...[
                if (index > 0) const SizedBox(height: 12),
                Text(
                  rows[index].label,
                  style: const TextStyle(
                    color: AppColors.inkMuted,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  rows[index].value,
                  style: const TextStyle(
                    color: Colors.black,
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                    height: 1.3,
                  ),
                ),
              ],
          ],
        ),
      ),
    );
  }
}
