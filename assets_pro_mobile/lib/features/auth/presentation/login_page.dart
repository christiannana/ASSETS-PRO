import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/api/api_exception.dart';
import '../../../core/app_scope.dart';
import '../../../core/widgets/request_error_dialog.dart';
import '../../../core/routing/app_routes.dart';
import '../../../core/session/session_scope.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/brand_logo.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

const _fieldRadius = BorderRadius.all(Radius.circular(10));
const _fieldFill = Color(0xFFF2F4F7);

/// Version affichée. Elle reprend le numéro de `pubspec.yaml`, sans le numéro de build.
const _appVersion = '1.0.4';

InputDecoration _loginField(InputDecoration decoration) {
  return decoration.copyWith(
    filled: true,
    fillColor: _fieldFill,
    border: const OutlineInputBorder(
      borderRadius: _fieldRadius,
      borderSide: BorderSide(color: AppColors.line),
    ),
    enabledBorder: const OutlineInputBorder(
      borderRadius: _fieldRadius,
      borderSide: BorderSide(color: AppColors.primary200),
    ),
    focusedBorder: const OutlineInputBorder(
      borderRadius: _fieldRadius,
      borderSide: BorderSide(color: AppColors.primary500, width: 1.5),
    ),
    errorBorder: const OutlineInputBorder(
      borderRadius: _fieldRadius,
      borderSide: BorderSide(color: AppColors.danger),
    ),
    focusedErrorBorder: const OutlineInputBorder(
      borderRadius: _fieldRadius,
      borderSide: BorderSide(color: AppColors.danger, width: 1.5),
    ),
  );
}

class _LoginPageState extends State<LoginPage> {
  final _username = TextEditingController();
  final _password = TextEditingController();
  final _passwordFocus = FocusNode();

  String? _usernameError;
  String? _passwordError;
  String? _formError;
  bool _obscure = true;
  bool _busy = false;

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  void _clearFormError() {
    if (_formError == null &&
        _usernameError == null &&
        _passwordError == null) {
      return;
    }
    setState(() {
      _formError = null;
      _usernameError = null;
      _passwordError = null;
    });
  }

  Future<void> _submit() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final username = _username.text;
    final password = _password.text;
    final usernameError = username.trim().isEmpty
        ? 'Saisissez votre identifiant.'
        : null;
    final passwordError = password.trim().isEmpty
        ? 'Saisissez votre mot de passe.'
        : null;

    if (usernameError != null || passwordError != null) {
      setState(() {
        _usernameError = usernameError;
        _passwordError = passwordError;
        _formError = null;
      });
      return;
    }

    setState(() => _busy = true);
    try {
      final session = await AppScope.of(context).api.login(username, password);
      if (!mounted) return;
      TextInput.finishAutofillContext(shouldSave: false);
      SessionScope.read(context).adopt(session);
      Navigator.of(
        context,
      ).pushNamedAndRemoveUntil(AppRoutes.menu, (route) => false);
    } catch (error) {
      if (!mounted) return;
      final failure = error is ApiException ? error : ApiException.unexpected;
      setState(() {
        _busy = false;
        _usernameError = null;
        _passwordError = null;
        _formError = failure.message;
      });
      await presentRequestError(context, failure);
    }
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return PopScope(
      canPop: !_busy,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: Stack(
          children: [
            SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  return SingleChildScrollView(
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.fromLTRB(20, 24, 20, 12),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        minHeight: constraints.maxHeight - 36,
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const SizedBox.shrink(),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 420),
                            child: AutofillGroup(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  const Center(child: BrandLogo(size: 168)),
                                  const SizedBox(height: 4),
                                  Text(
                                    'ASSETS PRO',
                                    textAlign: TextAlign.center,
                                    style: textTheme.headlineSmall?.copyWith(
                                      color: AppColors.primary900,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 0.4,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    'Inventaire du patrimoine',
                                    textAlign: TextAlign.center,
                                    style: textTheme.bodyMedium?.copyWith(
                                      color: AppColors.inkMuted,
                                    ),
                                  ),
                                  const SizedBox(height: 28),
                                  TextField(
                                    key: const Key('login-username'),
                                    controller: _username,
                                    textInputAction: TextInputAction.next,
                                    keyboardType: TextInputType.name,
                                    autofillHints: const [
                                      AutofillHints.username,
                                    ],
                                    autocorrect: false,
                                    enableSuggestions: false,
                                    textCapitalization:
                                        TextCapitalization.words,
                                    style: textTheme.bodyLarge?.copyWith(
                                      fontWeight: FontWeight.w700,
                                    ),
                                    onChanged: (_) => _clearFormError(),
                                    onSubmitted: (_) =>
                                        _passwordFocus.requestFocus(),
                                    decoration: _loginField(
                                      InputDecoration(
                                        labelText: 'Matricule',
                                        hintText: 'Matricule ou e-mail',
                                        errorText: _usernameError,
                                        prefixIcon: const Icon(Icons.person),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  TextField(
                                    key: const Key('login-password'),
                                    controller: _password,
                                    focusNode: _passwordFocus,
                                    obscureText: _obscure,
                                    textInputAction: TextInputAction.done,
                                    autofillHints: const [
                                      AutofillHints.password,
                                    ],
                                    autocorrect: false,
                                    enableSuggestions: false,
                                    style: textTheme.bodyLarge?.copyWith(
                                      fontWeight: FontWeight.w700,
                                    ),
                                    onChanged: (_) => _clearFormError(),
                                    onSubmitted: (_) => _submit(),
                                    decoration: _loginField(
                                      InputDecoration(
                                        labelText: 'Mot de passe',
                                        errorText: _passwordError,
                                        prefixIcon: const Icon(Icons.lock),
                                        suffixIcon: IconButton(
                                          tooltip: _obscure
                                              ? 'Afficher le mot de passe'
                                              : 'Masquer le mot de passe',
                                          onPressed: () => setState(
                                            () => _obscure = !_obscure,
                                          ),
                                          icon: Icon(
                                            _obscure
                                                ? Icons.visibility_outlined
                                                : Icons.visibility_off_outlined,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  if (_formError != null) ...[
                                    const SizedBox(height: 12),
                                    Semantics(
                                      liveRegion: true,
                                      child: DecoratedBox(
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFFDF2F4),
                                          borderRadius: BorderRadius.circular(
                                            6,
                                          ),
                                          border: Border.all(
                                            color: const Color(0xFFF3C3CB),
                                          ),
                                        ),
                                        child: Padding(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 12,
                                            vertical: 10,
                                          ),
                                          child: Text(
                                            _formError!,
                                            style: textTheme.bodyMedium
                                                ?.copyWith(
                                                  color: AppColors.danger,
                                                ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                  const SizedBox(height: 24),
                                  FilledButton(
                                    key: const Key('login-submit'),
                                    style: FilledButton.styleFrom(
                                      shape: const RoundedRectangleBorder(
                                        borderRadius: BorderRadius.all(
                                          Radius.circular(24),
                                        ),
                                      ),
                                    ),
                                    onPressed: _busy ? null : _submit,
                                    child: Text(
                                      _busy ? 'Connexion…' : 'Se connecter',
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const _LoginFooter(),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            if (_busy) const Positioned.fill(child: _LoginBusyOverlay()),
          ],
        ),
      ),
    );
  }
}

class _LoginBusyOverlay extends StatelessWidget {
  const _LoginBusyOverlay();

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Stack(
      children: [
        const ModalBarrier(dismissible: false, color: Color(0x7315273C)),
        Center(
          child: Semantics(
            liveRegion: true,
            label: 'Connexion en cours',
            child: Material(
              key: const Key('login-busy'),
              color: Colors.white,
              elevation: 8,
              shadowColor: AppColors.cardShadow,
              borderRadius: BorderRadius.circular(20),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 300),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(28, 28, 28, 24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const SizedBox(
                        width: 36,
                        height: 36,
                        child: CircularProgressIndicator(
                          strokeWidth: 3,
                          color: AppColors.primary500,
                        ),
                      ),
                      const SizedBox(height: 18),
                      Text(
                        'Connexion en cours',
                        textAlign: TextAlign.center,
                        style: textTheme.titleMedium?.copyWith(
                          color: AppColors.primary900,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Vérification de vos identifiants.',
                        textAlign: TextAlign.center,
                        style: textTheme.bodyMedium?.copyWith(
                          color: AppColors.inkMuted,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _LoginFooter extends StatelessWidget {
  const _LoginFooter();

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodyMedium?.copyWith(
      color: AppColors.inkMuted,
      fontSize: 12,
      height: 1.4,
    );
    return Padding(
      padding: const EdgeInsets.only(top: 24),
      child: Column(
        children: [
          Text(
            '© 2026 ASSETS PRO. Tous droits réservés.',
            textAlign: TextAlign.center,
            style: style,
          ),
          Text(
            'Version $_appVersion',
            textAlign: TextAlign.center,
            style: style,
          ),
        ],
      ),
    );
  }
}
