/// API on this machine's Wi-Fi address, so a phone on the same network can reach it.
/// Override at launch with `--dart-define=API_BASE_URL=http://hôte:3000/api/v1`.
const String apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  // defaultValue: 'http://192.168.243.177:3000/api/v1',
  defaultValue: 'https://assets-pro-api-799227144767.us-east1.run.app',
);

/// Time allowed to open the connection and to receive a JSON response.
const Duration apiConnectTimeout = Duration(seconds: 12);
const Duration apiReceiveTimeout = Duration(seconds: 20);

/// Photos are larger than a JSON call, so the upload budget is longer.
const Duration apiUploadTimeout = Duration(seconds: 60);
