import 'dart:convert';

import 'package:flutter/services.dart';

import 'models.dart';

class GameCatalog {
  GameCatalog({
    required this.cars,
    required this.ranks,
    required this.cities,
    required this.tracks,
    required this.races,
    required this.rivals,
    required this.championships,
    required this.upgrades,
    required this.missions,
    required this.dailies,
    required this.achievements,
    required this.customization,
    this.levelRanks = const [],
  });

  final List<CarDef> cars;
  final List<RankDef> ranks;
  final List<CityDef> cities;
  final List<TrackDef> tracks;
  final List<RaceDef> races;
  final List<RivalDef> rivals;
  final List<ChampionshipDef> championships;
  final List<UpgradeCategory> upgrades;
  final List<MissionDef> missions;
  final List<MissionDef> dailies;
  final List<AchievementDef> achievements;
  final Map<String, dynamic> customization;

  /// Rank needed to buy each upgrade level; index 0 is level 1.
  final List<String> levelRanks;

  CarDef car(String id) => cars.firstWhere((c) => c.id == id, orElse: () => cars.first);
  CityDef city(String id) => cities.firstWhere((c) => c.id == id, orElse: () => cities.first);
  RaceDef race(String id) => races.firstWhere((r) => r.id == id);
  TrackDef track(String id) => tracks.firstWhere((t) => t.id == id, orElse: () => tracks.first);
  RankDef rank(String id) => ranks.firstWhere((r) => r.id == id, orElse: () => ranks.first);

  /// Factory colour. Cars in a class share a paint list, so each takes a different one (as in the artwork).
  String defaultPaint(CarDef car) {
    final inClass = cars.where((c) => c.category == car.category).toList().indexOf(car);
    return car.paints[(inClass + 2) % car.paints.length];
  }

  int rankIndex(String id) => ranks.indexWhere((r) => r.id == id).clamp(0, ranks.length - 1);

  bool rankAtLeast(String have, String need) => rankIndex(have) >= rankIndex(need);

  RankDef rankForReputation(int rep) {
    var current = ranks.first;
    for (final r in ranks) {
      if (rep >= r.reputation) current = r;
    }
    return current;
  }

  static Future<GameCatalog> load() async {
    Future<Map<String, dynamic>> read(String name) async {
      final raw = await rootBundle.loadString('assets/data/$name.json');
      return jsonDecode(raw) as Map<String, dynamic>;
    }

    final cars = await read('cars');
    final ranks = await read('ranks');
    final cities = await read('cities');
    final tracks = await read('tracks');
    final races = await read('races');
    final rivals = await read('rivals');
    final championships = await read('championships');
    final upgrades = await read('upgrades');
    final missions = await read('missions');
    final achievements = await read('achievements');
    final customization = await read('customization');

    return GameCatalog(
      cars: (cars['cars'] as List).map((e) => CarDef.fromJson(e as Map<String, dynamic>)).toList(),
      ranks: (ranks['ranks'] as List).map((e) => RankDef.fromJson(e as Map<String, dynamic>)).toList(),
      cities: (cities['cities'] as List).map((e) => CityDef.fromJson(e as Map<String, dynamic>)).toList(),
      tracks: (tracks['tracks'] as List).map((e) => TrackDef.fromJson(e as Map<String, dynamic>)).toList(),
      races: (races['races'] as List).map((e) => RaceDef.fromJson(e as Map<String, dynamic>)).toList(),
      rivals: (rivals['rivals'] as List).map((e) => RivalDef.fromJson(e as Map<String, dynamic>)).toList(),
      championships: (championships['championships'] as List)
          .map((e) => ChampionshipDef.fromJson(e as Map<String, dynamic>))
          .toList(),
      upgrades: (upgrades['categories'] as List)
          .map((e) => UpgradeCategory.fromJson(e as Map<String, dynamic>))
          .toList(),
      missions: (missions['missions'] as List).map((e) => MissionDef.fromJson(e as Map<String, dynamic>)).toList(),
      dailies: (missions['dailies'] as List).map((e) => MissionDef.fromJson(e as Map<String, dynamic>)).toList(),
      achievements:
          (achievements['achievements'] as List).map((e) => AchievementDef.fromJson(e as Map<String, dynamic>)).toList(),
      customization: customization,
      levelRanks: (upgrades['levelRanks'] as List? ?? const []).cast<String>(),
    );
  }
}
