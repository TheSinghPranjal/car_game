import '../data/models.dart';

CarStats applyUpgrades({
  required CarStats base,
  required Map<String, int> levels,
  required List<UpgradeCategory> categories,
  Map<String, String>? customization,
  Map<String, dynamic>? customTable,
}) {
  var stats = base.copyWith();
  final byId = {for (final c in categories) c.id: c};
  levels.forEach((id, level) {
    final cat = byId[id];
    if (cat == null || level <= 0) return;
    final lv = level.clamp(0, cat.maxLevel);
    final fx = cat.effects;
    if (fx['powerHp'] != null) stats = stats.copyWith(powerHp: stats.powerHp * (1 + fx['powerHp']! * lv));
    if (fx['torqueNm'] != null) stats = stats.copyWith(torqueNm: stats.torqueNm * (1 + fx['torqueNm']! * lv));
    if (fx['grip'] != null) stats = stats.copyWith(grip: stats.grip * (1 + fx['grip']! * lv));
    if (fx['driftBias'] != null) {
      stats = stats.copyWith(driftBias: (stats.driftBias + fx['driftBias']! * lv).clamp(0, 1.2));
    }
    if (fx['brakePower'] != null) stats = stats.copyWith(brakePower: stats.brakePower * (1 + fx['brakePower']! * lv));
    if (fx['offroad'] != null) stats = stats.copyWith(offroad: (stats.offroad + fx['offroad']! * lv).clamp(0, 1.2));
    if (fx['nitroCapacity'] != null) {
      stats = stats.copyWith(nitroCapacity: stats.nitroCapacity * (1 + fx['nitroCapacity']! * lv));
    }
    if (fx['massKg'] != null) stats = stats.copyWith(massKg: stats.massKg * (1 + fx['massKg']! * lv));
    if (fx['finalDrive'] != null) stats = stats.copyWith(finalDrive: stats.finalDrive * (1 + fx['finalDrive']! * lv));
  });

  if (customization != null && customTable != null) {
    final spoilers = (customTable['spoilers'] as List?) ?? [];
    final kits = (customTable['kits'] as List?) ?? [];
    final spoiler = spoilers.cast<Map>().firstWhere(
          (s) => s['id'] == customization['spoiler'],
          orElse: () => {},
        );
    final kit = kits.cast<Map>().firstWhere(
          (s) => s['id'] == customization['kit'],
          orElse: () => {},
        );
    stats = stats.copyWith(
      massKg: stats.massKg + ((spoiler['massKg'] as num?)?.toDouble() ?? 0) + ((kit['massKg'] as num?)?.toDouble() ?? 0),
      downforce: stats.downforce + ((spoiler['downforce'] as num?)?.toDouble() ?? 0),
      dragCd: stats.dragCd + ((kit['dragCd'] as num?)?.toDouble() ?? 0),
    );
  }
  return stats;
}
