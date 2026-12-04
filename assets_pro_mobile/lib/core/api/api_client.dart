import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'api_config.dart';
import 'api_exception.dart';
import 'api_models.dart';

class ApiClient {
  ApiClient({http.Client? httpClient}) : _http = httpClient ?? http.Client();

  final http.Client _http;
  String? _accessToken;
  String? _refreshToken;

  Future<AuthSession?> restore() async {
    final prefs = await SharedPreferences.getInstance();
    final refresh = prefs.getString('refreshToken');
    if (refresh == null || refresh.isEmpty) return null;
    _refreshToken = refresh;
    try {
      await _refresh();
      return _loadMe();
    } catch (_) {
      await clear();
      return null;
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
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('refreshToken', _refreshToken!);
    return _loadMe();
  }

  Future<void> logout() async {
    final refresh = _refreshToken;
    _accessToken = null;
    _refreshToken = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('refreshToken');
    if (refresh == null) return;
    try {
      await _send('POST', '/auth/logout', auth: false, json: {'refreshToken': refresh});
    } catch (_) {
      // La session locale est déjà fermée.
    }
  }

  Future<void> clear() async {
    _accessToken = null;
    _refreshToken = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('refreshToken');
  }

  Future<List<HomeEntry>> home(String userId) async {
    final assets = await _page('/biens', {
      'createdBy': userId,
      'limit': '50',
      'sort': 'createdAt:desc',
    });
    final inventories = await _page('/inventaires', {
      'utilisateurId': userId,
      'limit': '50',
    });
    final entries = <HomeEntry>[
      for (final row in assets)
        HomeEntry(
          id: row['id'] as String,
          title: row['designation'] as String? ?? 'Bien',
          subtitle: row['codeBien'] as String? ?? '',
          kind: 'Créé',
          at: DateTime.tryParse(row['createdAt']?.toString() ?? '') ?? DateTime.now(),
          review: row['etat'] == 'DEFECTUEUX' || row['etat'] == 'HORS_SERVICE',
        ),
      for (final row in inventories)
        HomeEntry(
          id: row['id'] as String,
          title: row['designation'] as String? ?? 'Constat',
          subtitle: row['codeBien'] as String? ?? '',
          kind: 'Inventorié',
          at: DateTime.tryParse(row['constateLe']?.toString() ?? '') ?? DateTime.now(),
          review: row['etatConstate'] == 'DEFECTUEUX' || row['etatConstate'] == 'HORS_SERVICE',
        ),
    ];
    entries.sort((a, b) => b.at.compareTo(a.at));
    return entries;
  }

  Future<List<NamedRef>> categories() => _named('/categories-biens', (row) => '${row['code']} — ${row['libelle']}');

  Future<List<NamedRef>> sites() => _named('/sites', (row) => '${row['code']} — ${row['nom']}');

  Future<List<NamedRef>> zones(String siteId) {
    return _named('/zones', (row) => '${row['code']} — ${row['nom']}', {'siteId': siteId});
  }

  Future<List<NamedRef>> places(String zoneId) {
    return _named('/emplacements', (row) => '${row['code']} — ${row['nom']}', {'zoneId': zoneId});
  }

  /// Null when the scanned value matches no asset.
  Future<ScannedAsset?> scan(String value) async {
    try {
      final body = await _send('GET', '/biens/scan/${Uri.encodeComponent(value)}');
      return ScannedAsset(
        id: body['id'] as String,
        codeBien: body['codeBien'] as String? ?? value,
        designation: body['designation'] as String? ?? 'Bien',
        etat: body['etat'] as String? ?? 'BON',
      );
    } on ApiException catch (error) {
      if (error.message.toLowerCase().contains('inconnu') || error.message.toLowerCase().contains('introuvable')) {
        return null;
      }
      rethrow;
    }
  }

  Future<String> createAsset({
    required String designation,
    required String categorieId,
    required String emplacementId,
    required String dateAcquisition,
    required num valeurAcquisition,
    required String etat,
    required String statut,
    String? urlPhoto,
  }) async {
    final body = await _send('POST', '/biens', json: {
      'designation': designation,
      'categorieId': categorieId,
      'emplacementId': emplacementId,
      'dateAcquisition': dateAcquisition,
      'valeurAcquisition': valeurAcquisition,
      'etat': etat,
      'statut': statut,
      'devise': 'XAF',
      if (urlPhoto != null && urlPhoto.isNotEmpty) 'urlPhoto': urlPhoto,
    });
    return body['id'] as String;
  }

  Future<void> createInventory({
    required String bienId,
    required String etat,
    required String emplacementId,
    String? commentaire,
    String? photoPath,
  }) async {
    if (photoPath == null || photoPath.isEmpty) {
      await _send('POST', '/inventaires', json: {
        'bienId': bienId,
        'etatConstate': etat,
        'emplacementConstateId': emplacementId,
        if (commentaire != null && commentaire.isNotEmpty) 'commentaire': commentaire,
      });
      return;
    }
    final uri = Uri.parse('$apiBaseUrl/inventaires');
    final request = http.MultipartRequest('POST', uri);
    request.headers['Authorization'] = 'Bearer $_accessToken';
    request.fields['bienId'] = bienId;
    request.fields['etatConstate'] = etat;
    request.fields['emplacementConstateId'] = emplacementId;
    if (commentaire != null && commentaire.isNotEmpty) {
      request.fields['commentaire'] = commentaire;
    }
    request.files.add(await http.MultipartFile.fromPath('photo', photoPath));
    final response = await _http.send(request);
    final text = await response.stream.bytesToString();
    if (response.statusCode >= 400) {
      final decoded = text.isEmpty ? null : jsonDecode(text);
      throw ApiException(messageFromBody(decoded, response.statusCode));
    }
  }

  Future<AuthSession> _loadMe() async {
    final me = await _send('GET', '/auth/me');
    return AuthSession(
      accessToken: _accessToken!,
      refreshToken: _refreshToken!,
      userId: me['id'] as String,
      prenom: me['prenom'] as String? ?? '',
      nom: me['nom'] as String? ?? '',
      matricule: me['matricule'] as String?,
    );
  }

  Future<List<Map<String, dynamic>>> _page(String path, Map<String, String> query) async {
    final body = await _send('GET', path, query: query);
    final data = body['data'];
    if (data is! List) return const [];
    return data.whereType<Map>().map((row) => Map<String, dynamic>.from(row)).toList();
  }

  Future<List<NamedRef>> _named(
    String path,
    String Function(Map<String, dynamic>) label, [
    Map<String, String> query = const {},
  ]) async {
    final rows = await _page(path, {'limit': '100', ...query});
    return [
      for (final row in rows)
        if (row['id'] is String) NamedRef(id: row['id'] as String, label: label(row)),
    ];
  }

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    bool auth = true,
    Map<String, String>? query,
    Map<String, dynamic>? json,
    bool retried = false,
  }) async {
    final uri = Uri.parse('$apiBaseUrl$path').replace(queryParameters: query == null || query.isEmpty ? null : query);
    final headers = <String, String>{'Accept': 'application/json'};
    if (json != null) headers['Content-Type'] = 'application/json';
    if (auth && _accessToken != null) headers['Authorization'] = 'Bearer $_accessToken';
    final response = await _http.send(_request(method, uri, headers, json));
    final text = await response.stream.bytesToString();
    final decoded = text.isEmpty ? null : jsonDecode(text);
    if (response.statusCode == 401 && auth && !retried && _refreshToken != null) {
      await _refresh();
      return _send(method, path, auth: auth, query: query, json: json, retried: true);
    }
    if (response.statusCode >= 400) {
      throw ApiException(messageFromBody(decoded, response.statusCode));
    }
    if (decoded is Map<String, dynamic>) return decoded;
    if (decoded is Map) return Map<String, dynamic>.from(decoded);
    return {};
  }

  Future<void> _refresh() async {
    final refresh = _refreshToken;
    if (refresh == null) throw const ApiException('Session expirée.');
    final body = await _send('POST', '/auth/refresh', auth: false, json: {'refreshToken': refresh}, retried: true);
    _accessToken = body['accessToken'] as String;
    _refreshToken = body['refreshToken'] as String;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('refreshToken', _refreshToken!);
  }

  http.Request _request(String method, Uri uri, Map<String, String> headers, Map<String, dynamic>? json) {
    final request = http.Request(method, uri);
    request.headers.addAll(headers);
    if (json != null) request.body = jsonEncode(json);
    return request;
  }
}
