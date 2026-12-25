import 'dart:convert';

int checksumFor(Map<String, dynamic> payload) {
  final copy = Map<String, dynamic>.from(payload)..remove('checksum');
  final raw = jsonEncode(copy);
  var hash = 2166136261;
  for (final unit in raw.codeUnits) {
    hash ^= unit;
    hash = (hash * 16777619) & 0x7fffffff;
  }
  return hash;
}

String encodeSave(Map<String, dynamic> payload) {
  final withSum = Map<String, dynamic>.from(payload);
  withSum['checksum'] = checksumFor(withSum);
  return jsonEncode(withSum);
}

Map<String, dynamic>? decodeSave(String raw) {
  try {
    final map = jsonDecode(raw) as Map<String, dynamic>;
    final expected = map['checksum'];
    if (expected is! int) return null;
    if (checksumFor(map) != expected) return null;
    if ((map['version'] as int? ?? 0) < 1) return null;
    return map;
  } catch (_) {
    return null;
  }
}
