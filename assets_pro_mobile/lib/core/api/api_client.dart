import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_config.dart';
import 'api_exception.dart';
import 'api_models.dart';

Dio buildApiDio() {
  return Dio(
    BaseOptions(
      baseUrl: apiBaseUrl,
      connectTimeout: apiConnectTimeout,
      receiveTimeout: apiReceiveTimeout,
      sendTimeout: apiReceiveTimeout,
      headers: const {'Accept': 'application/json'},
      responseType: ResponseType.json,
      validateStatus: (status) => status != null,
    ),
  );
}

class ApiClient {
  ApiClient({Dio? dio}) : _dio = dio ?? buildApiDio();

  final Dio _dio;
  String? _accessToken;
  String? _refreshToken;

  static const _refreshTokenKey = 'refreshToken';
  static const _profileKey = 'sessionProfile';

  Future<AuthSession?> restore() async {
    final prefs = await SharedPreferences.getInstance();
    final refresh = prefs.getString(_refreshTokenKey);
    if (refresh == null || refresh.isEmpty) return null;
    _refreshToken = refresh;
    try {
      await _refresh();
      final session = await _loadMe();
      await _remember(session);
      return session;
    } catch (error) {
      if (error is ApiException && error.kind == ApiFailureKind.unauthorized) {
        await clear();
        return null;
      }
      return _cachedSession(prefs, refresh);
    }
  }

  Future<AuthSession> login(String identifiant, String password) async {
    final body = await _send(
      'POST',
      '/auth/login',
      auth: false,
      json: {'identifiant': identifiant.trim(), 'motDePasse': password},
    );
    _accessToken = body['accessToken'] as String;
    _refreshToken = body['refreshToken'] as String;
    final session = await _loadMe();
    await _remember(session);
    return session;
  }

  Future<void> logout() async {
    final refresh = _refreshToken;
    _accessToken = null;
    _refreshToken = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_refreshTokenKey);
    await prefs.remove(_profileKey);
    if (refresh == null) return;
    try {
      await _send(
        'POST',
        '/auth/logout',
        auth: false,
        json: {'refreshToken': refresh},
      );
    } catch (_) {
      // La session locale est déjà fermée.
    }
  }

  Future<void> clear() async {
    _accessToken = null;
    _refreshToken = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_refreshTokenKey);
    await prefs.remove(_profileKey);
  }

  Future<void> _remember(AuthSession session) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_refreshTokenKey, session.refreshToken);
    await prefs.setString(
      _profileKey,
      jsonEncode({
        'id': session.userId,
        'prenom': session.prenom,
        'nom': session.nom,
        'matricule': session.matricule,
      }),
    );
  }

  AuthSession? _cachedSession(SharedPreferences prefs, String refresh) {
    final raw = prefs.getString(_profileKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final data = jsonDecode(raw);
      if (data is! Map) return null;
      final id = data['id'];
      if (id is! String || id.isEmpty) return null;
      return AuthSession(
        accessToken: '',
        refreshToken: refresh,
        userId: id,
        prenom: data['prenom'] as String? ?? '',
        nom: data['nom'] as String? ?? '',
        matricule: data['matricule'] as String?,
      );
    } catch (_) {
      return null;
    }
  }

  Future<List<HomeEntry>> home(String userId) async {
    final assets = await _page('/biens', {
      'createdBy': userId,
      'limit': '20',
      'sort': 'createdAt:desc',
    });
    final inventories = await _page('/inventaires', {
      'utilisateurId': userId,
      'limit': '20',
    });
    final entries = <HomeEntry>[
      for (final row in assets)
        HomeEntry(
          id: row['id'] as String,
          title: row['designation'] as String? ?? 'Bien',
          subtitle: row['codeBien'] as String? ?? '',
          kind: 'Créé',
          at:
              DateTime.tryParse(row['createdAt']?.toString() ?? '') ??
              DateTime.now(),
          review: row['etat'] == 'DEFECTUEUX' || row['etat'] == 'HORS_SERVICE',
          photoUrl: _text(row['urlPhoto']),
          bienId: row['id'] as String,
          etat: _text(row['etat']),
          statut: _text(row['statut']),
          categorieId: _nodeId(row['categorie']),
          categorieLabel: _nodeLabel(row['categorie']),
          siteId: _nodeId(_child(row['emplacement'], 'site')),
          siteLabel: _nodeLabel(_child(row['emplacement'], 'site')),
          zoneId: _nodeId(_child(row['emplacement'], 'zone')),
          zoneLabel: _nodeLabel(_child(row['emplacement'], 'zone')),
          emplacementId: _nodeId(_child(row['emplacement'], 'emplacement')),
          emplacementLabel: _nodeLabel(
            _child(row['emplacement'], 'emplacement'),
          ),
          dateAcquisition: _dateText(row['dateAcquisition']),
          valeurAcquisition: _numOf(row['valeurAcquisition']),
          version: _intOf(row['version']),
        ),
      for (final row in inventories)
        HomeEntry(
          id: row['id'] as String,
          title: row['designation'] as String? ?? 'Constat',
          subtitle: row['codeBien'] as String? ?? '',
          kind: 'Inventorié',
          at:
              DateTime.tryParse(row['constateLe']?.toString() ?? '') ??
              DateTime.now(),
          review:
              row['etatConstate'] == 'DEFECTUEUX' ||
              row['etatConstate'] == 'HORS_SERVICE',
          photoUrl: _text(row['urlPhoto']),
          bienId: _text(row['bienId']),
          etat: _text(row['etatConstate']),
          siteId: _text(row['siteId']),
          siteLabel: _pairLabel(row['siteCode'], row['siteNom']),
          zoneId: _text(row['zoneId']),
          zoneLabel: _pairLabel(row['zoneCode'], row['zoneNom']),
          emplacementId: _text(row['emplacementConstateId']),
          emplacementLabel: _pairLabel(
            row['emplacementCode'],
            row['emplacementNom'],
          ),
          commentaire: _text(row['commentaire']),
        ),
    ];
    entries.sort((a, b) => b.at.compareTo(a.at));
    if (entries.length > 20) return entries.sublist(0, 20);
    return entries;
  }

  Future<List<NamedRef>> categories() => _named(
    '/categories-biens',
    (row) => '${row['code']} — ${row['libelle']}',
  );

  Future<List<NamedRef>> sites() =>
      _named('/sites', (row) => '${row['code']} — ${row['nom']}');

  Future<List<NamedRef>> zones(String siteId) {
    return _places('/zones', 'nom', {'siteId': siteId});
  }

  Future<List<NamedRef>> places(String zoneId) {
    return _places('/emplacements', 'nom', {'zoneId': zoneId});
  }

  /// Null when the scanned value matches no asset.
  Future<ScannedAsset?> scan(String value) async {
    try {
      final body = await _send(
        'GET',
        '/biens/scan/${Uri.encodeComponent(value)}',
      );
      return ScannedAsset.fromJson(body, fallbackCode: value);
    } on ApiException catch (error) {
      if (error.statusCode == 404 ||
          error.message.toLowerCase().contains('inconnu') ||
          error.message.toLowerCase().contains('introuvable')) {
        return null;
      }
      rethrow;
    }
  }

  /// The latest constat for this asset, or null when it has never been inventoried.
  Future<PriorInventory?> priorInventory(String bienId) async {
    final rows = await _page('/inventaires', {
      'bienId': bienId,
      'limit': '1',
    });
    if (rows.isEmpty) return null;
    final row = rows.first;
    final author = [
      row['utilisateurPrenom']?.toString().trim() ?? '',
      row['utilisateurNom']?.toString().trim() ?? '',
    ].where((part) => part.isNotEmpty).join(' ');
    return PriorInventory(
      at: DateTime.tryParse(row['constateLe']?.toString() ?? ''),
      author: author.isEmpty ? null : author,
    );
  }

  Future<String> createAsset({
    required String codeBien,
    required String designation,
    required String categorieId,
    required String emplacementId,
    required String dateAcquisition,
    required num valeurAcquisition,
    required String etat,
    required String statut,
    required String photoPath,
  }) async {
    final body = await _sendFile(
      '/biens',
      fields: {
        'codeBien': codeBien,
        'designation': designation,
        'categorieId': categorieId,
        'emplacementId': emplacementId,
        'dateAcquisition': dateAcquisition,
        'valeurAcquisition': valeurAcquisition.toString(),
        'etat': etat,
        'statut': statut,
        'devise': 'XAF',
      },
      filePath: photoPath,
    );
    return body['id'] as String;
  }

  Future<void> updateAsset({
    required String id,
    required int version,
    required String designation,
    required String categorieId,
    required String emplacementId,
    required String dateAcquisition,
    required num valeurAcquisition,
    required String etat,
    required String statut,
    String? photoPath,
  }) async {
    await _send(
      'PATCH',
      '/biens/$id',
      json: {
        'version': version,
        'designation': designation,
        'categorieId': categorieId,
        'emplacementId': emplacementId,
        'dateAcquisition': dateAcquisition,
        'valeurAcquisition': valeurAcquisition,
        'etat': etat,
        'statut': statut,
      },
    );
    if (photoPath == null) return;
    await _sendFile('/biens/$id/photo', fields: const {}, filePath: photoPath);
  }

  Future<void> createInventory({
    required String bienId,
    required String etat,
    required String emplacementId,
    required String photoPath,
    String? commentaire,
  }) async {
    await _sendFile(
      '/inventaires',
      fields: {
        'bienId': bienId,
        'etatConstate': etat,
        'emplacementConstateId': emplacementId,
        if (commentaire != null && commentaire.isNotEmpty)
          'commentaire': commentaire,
      },
      filePath: photoPath,
    );
  }

  Future<void> updateInventory({
    required String id,
    required String etat,
    required String emplacementId,
    String? commentaire,
    String? photoPath,
  }) async {
    final fields = {
      'etatConstate': etat,
      'emplacementConstateId': emplacementId,
      'commentaire': commentaire ?? '',
    };
    if (photoPath == null) {
      await _send('PATCH', '/inventaires/$id', json: fields);
      return;
    }
    await _sendFile(
      '/inventaires/$id',
      fields: fields,
      filePath: photoPath,
      method: 'PATCH',
    );
  }

  Future<AuthSession> _loadMe() async {
    final me = await profile();
    return AuthSession(
      accessToken: _accessToken!,
      refreshToken: _refreshToken!,
      userId: me.id,
      prenom: me.prenom,
      nom: me.nom,
      matricule: me.matricule,
    );
  }

  Future<AccountProfile> profile() async {
    final me = await _send('GET', '/auth/me');
    return AccountProfile.fromJson(me);
  }

  Future<List<Map<String, dynamic>>> _page(
    String path,
    Map<String, String> query,
  ) async {
    final body = await _send('GET', path, query: query);
    final data = body['data'];
    if (data is! List) return const [];
    return data
        .whereType<Map>()
        .map((row) => Map<String, dynamic>.from(row))
        .toList();
  }

  Future<List<NamedRef>> _named(
    String path,
    String Function(Map<String, dynamic>) label, [
    Map<String, String> query = const {},
  ]) async {
    final rows = await _page(path, {'limit': '100', ...query});
    return [
      for (final row in rows)
        if (row['id'] is String)
          NamedRef(id: row['id'] as String, label: label(row)),
    ];
  }

  Future<List<NamedRef>> _places(
    String path,
    String nameKey,
    Map<String, String> query,
  ) async {
    final rows = await _page(path, {'limit': '100', ...query});
    final refs = [
      for (final row in rows)
        if (row['id'] is String) _codedRef(row, nameKey),
    ];
    refs.sort((a, b) {
      final byName = (a.title ?? a.label).toLowerCase().compareTo(
        (b.title ?? b.label).toLowerCase(),
      );
      if (byName != 0) return byName;
      return (a.code ?? '').toLowerCase().compareTo(
        (b.code ?? '').toLowerCase(),
      );
    });
    return refs;
  }

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    bool auth = true,
    Map<String, String>? query,
    Map<String, dynamic>? json,
    bool retried = false,
  }) async {
    try {
      final response = await _dio.request<dynamic>(
        path,
        data: json,
        queryParameters: query == null || query.isEmpty ? null : query,
        options: Options(
          method: method,
          contentType: json == null ? null : Headers.jsonContentType,
          headers: _authHeader(auth),
        ),
      );
      return _accept(
        response,
        path: path,
        auth: auth,
        retried: retried,
        retry: () => _send(
          method,
          path,
          auth: auth,
          query: query,
          json: json,
          retried: true,
        ),
      );
    } on DioException catch (error) {
      throw failureFromDio(error);
    }
  }

  Future<Map<String, dynamic>> _sendFile(
    String path, {
    required Map<String, String> fields,
    required String filePath,
    String method = 'POST',
    bool retried = false,
  }) async {
    try {
      final response = await _dio.request<dynamic>(
        path,
        data: FormData.fromMap({
          ...fields,
          'photo': await MultipartFile.fromFile(
            filePath,
            filename: filePath.split(Platform.pathSeparator).last,
          ),
        }),
        options: Options(
          method: method,
          headers: _authHeader(true),
          sendTimeout: apiUploadTimeout,
          receiveTimeout: apiUploadTimeout,
        ),
      );
      return _accept(
        response,
        path: path,
        auth: true,
        retried: retried,
        retry: () => _sendFile(
          path,
          fields: fields,
          filePath: filePath,
          method: method,
          retried: true,
        ),
      );
    } on DioException catch (error) {
      throw failureFromDio(error);
    }
  }

  Future<Map<String, dynamic>> _accept(
    Response<dynamic> response, {
    required String path,
    required bool auth,
    required bool retried,
    required Future<Map<String, dynamic>> Function() retry,
  }) async {
    final status = response.statusCode ?? 0;
    if (status == 401 && auth && !retried && _refreshToken != null) {
      await _refresh();
      return retry();
    }
    if (status >= 400) {
      throw failureFromStatus(status, response.data, path: path);
    }
    final data = response.data;
    if (data is Map<String, dynamic>) return data;
    if (data is Map) return Map<String, dynamic>.from(data);
    return {};
  }

  Future<void> _refresh() async {
    final refresh = _refreshToken;
    if (refresh == null) throw ApiException.sessionExpired;
    final body = await _send(
      'POST',
      '/auth/refresh',
      auth: false,
      json: {'refreshToken': refresh},
      retried: true,
    );
    _accessToken = body['accessToken'] as String;
    _refreshToken = body['refreshToken'] as String;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_refreshTokenKey, _refreshToken!);
  }

  Map<String, String>? _authHeader(bool auth) {
    if (!auth || _accessToken == null || _accessToken!.isEmpty) return null;
    return {'Authorization': 'Bearer $_accessToken'};
  }
}

NamedRef _codedRef(Map<String, dynamic> row, String nameKey) {
  final code = row['code']?.toString().trim() ?? '';
  final name = row[nameKey]?.toString().trim() ?? '';
  final label = [
    if (code.isNotEmpty) code,
    if (name.isNotEmpty) name,
  ].join(' — ');
  return NamedRef(
    id: row['id'] as String,
    label: label.isEmpty ? 'Sans nom' : label,
    code: code.isEmpty ? null : code,
    title: name.isEmpty ? null : name,
  );
}

String? _text(Object? value) {
  final text = value?.toString().trim() ?? '';
  return text.isEmpty ? null : text;
}

String? _dateText(Object? value) {
  final text = _text(value);
  if (text == null || text.length < 10) return null;
  return text.substring(0, 10);
}

int? _intOf(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '');
}

num? _numOf(Object? value) {
  if (value is num) return value;
  return num.tryParse(value?.toString() ?? '');
}

Object? _child(Object? node, String key) {
  if (node is Map) return node[key];
  return null;
}

String? _nodeId(Object? node) {
  if (node is Map && node['id'] is String) return node['id'] as String;
  return null;
}

String? _nodeLabel(Object? node) {
  if (node is! Map) return null;
  return _pairLabel(
    node['code'] ?? node['libelle'],
    node['nom'] ?? node['libelle'],
  );
}

String? _pairLabel(Object? code, Object? name) {
  final left = code?.toString().trim() ?? '';
  final right = name?.toString().trim() ?? '';
  if (left.isNotEmpty && right.isNotEmpty && left != right) {
    return '$left — $right';
  }
  if (left.isNotEmpty) return left;
  if (right.isNotEmpty) return right;
  return null;
}
