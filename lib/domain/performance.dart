import 'dart:math';

import '../data/models.dart';

/// What a car does on dry asphalt, found by running the same straight-line physics the race uses.
class CarPerformance {
  const CarPerformance({required this.topKmh, required this.to100, required this.brakeMetres, required this.stats});
  final double topKmh;
  final double to100;
  final double brakeMetres;
  final CarStats stats;

  // Each bar runs from the weakest to the strongest car in the game.
  double get speedBar => _bar(topKmh, 150, 460);
  double get accelBar => _bar(1 / to100, 1 / 9, 1 / 2);
  double get gripBar => _bar(stats.grip, 0.75, 1.45);
  double get brakeBar => _bar(1 / brakeMetres, 1 / 60, 1 / 26);
  double get offroadBar => _bar(stats.offroad, 0, 1);
  double get driftBar => _bar(stats.driftBias, 0.2, 1);

  /// Overall road rating, 100 to 999.
  int get rating => (100 + 899 * (speedBar * 0.3 + accelBar * 0.3 + gripBar * 0.25 + brakeBar * 0.15)).round();

  static double _bar(double v, double lo, double hi) => ((v - lo) / (hi - lo)).clamp(0.04, 1.0);

  factory CarPerformance.of(CarStats s, {double shiftTime = 0.28}) {
    const dt = 1 / 60;
    const wheel = 0.33;
    double loss(double v) => (0.5 * 1.2 * s.dragCd * 2.05 * v * v) / s.massKg + 0.015 * 9.81;

    var speed = 0.0;
    var throttle = 0.0;
    var gear = 1;
    var shift = 0.0;
    var rpm = 900.0;
    var to100 = 60.0;
    for (var t = 0.0; t < 60; t += dt) {
      throttle += (1 - throttle) * (1 - exp(-10 * dt));
      if (shift > 0) shift -= dt;
      if (shift <= 0 && rpm > 6800 && gear < s.gearRatios.length) {
        gear++;
        shift = shiftTime;
      }
      final ratio = s.gearRatios[gear - 1] * s.finalDrive;
      rpm = (speed / wheel * ratio * 9.55).clamp(900, 7600);
      final force = min(s.torqueNm * ratio / wheel, s.powerHp * 745.7 / max(6, speed) * 1.15);
      final pull = force * throttle * (0.55 + rpm / 9000).clamp(0.62, 1.08) * (shift > 0 ? 0.2 : 1);
      speed = (speed + (pull / s.massKg - loss(speed)) * dt).clamp(0, 38 + s.powerHp * 0.12);
      if (to100 == 60 && speed * 3.6 >= 100) to100 = t;
    }
    final top = speed * 3.6;

    speed = 27.8;
    var brake = 0.0;
    var metres = 0.0;
    while (speed > 0.5 && metres < 300) {
      brake += (1 - brake) * (1 - exp(-14 * dt));
      speed -= (brake * s.brakePower * 11 * 0.92 + loss(speed)) * dt;
      metres += speed * dt;
    }
    return CarPerformance(topKmh: top, to100: to100, brakeMetres: metres, stats: s);
  }
}
