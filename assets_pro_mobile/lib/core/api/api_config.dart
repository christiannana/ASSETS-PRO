/// API on this machine's Wi-Fi address, so a phone on the same network can reach it.
/// Override at launch with `--dart-define=API_BASE_URL=http://hôte:3000/api/v1`.
const String apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://10.76.133.177:3000/api/v1',
);
