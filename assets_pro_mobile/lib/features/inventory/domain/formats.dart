import 'dart:math';

/// Local identifier. Not an API UUID: the record stays on the device.
String newLocalId() {
  final random = Random.secure();
  final time = DateTime.now().microsecondsSinceEpoch.toRadixString(16);
  final salt = random.nextInt(0xFFFFFF).toRadixString(16).padLeft(6, '0');
  return '$time$salt';
}

String? blankToNull(String? value) {
  final trimmed = value?.trim();
  if (trimmed == null || trimmed.isEmpty) return null;
  return trimmed;
}

/// Accepts `1 234,5` or `1234.50`. Empty becomes `0.00`.
String? normalizeMoney(String raw) {
  final text = raw.trim().replaceAll(' ', '').replaceAll(',', '.');
  if (text.isEmpty) return '0.00';
  if (!RegExp(r'^\d+(\.\d{0,2})?$').hasMatch(text)) return null;
  final parts = text.split('.');
  final fraction = (parts.length == 2 ? parts[1] : '').padRight(2, '0');
  return '${parts[0]}.$fraction';
}

String formatMoney(String canonical, String devise) {
  final parts = canonical.split('.');
  final whole = parts[0];
  final buffer = StringBuffer();
  for (var index = 0; index < whole.length; index++) {
    final remaining = whole.length - index;
    if (index > 0 && remaining % 3 == 0) buffer.write('\u202f');
    buffer.write(whole[index]);
  }
  final fraction = parts.length == 2 ? parts[1] : '00';
  return '$buffer,$fraction $devise';
}

String formatIsoDate(String iso) {
  final parts = iso.split('-');
  if (parts.length != 3) return iso;
  return '${parts[2]}/${parts[1]}/${parts[0]}';
}

String formatTimestamp(DateTime value) {
  final local = value.toLocal();
  String two(int number) => number.toString().padLeft(2, '0');
  return '${two(local.day)}/${two(local.month)}/${local.year} · ${two(local.hour)}:${two(local.minute)}';
}

String toIsoDate(DateTime value) {
  final local = DateTime(value.year, value.month, value.day);
  String two(int number) => number.toString().padLeft(2, '0');
  return '${local.year}-${two(local.month)}-${two(local.day)}';
}
