import 'dart:math';

import '../data/catalog.dart';
import '../data/models.dart';
import '../data/player_save.dart';

class RewardOutcome {
  RewardOutcome({
    required this.applied,
    required this.credits,
    required this.reputation,
    required this.rankId,
    required this.unlockedCars,
    required this.unlockedCities,
    required this.messages,
  });
  final bool applied;
  final int credits;
  final int reputation;
  final String rankId;
  final List<String> unlockedCars;
  final List<String> unlockedCities;
  final List<String> messages;
}

class CareerService {
  CareerService(this.catalog);
  final GameCatalog catalog;

  void refreshProgress(PlayerSave save) {
    final rank = catalog.rankForReputation(save.reputation);
    save.rankId = rank.id;
    for (final city in catalog.cities) {
      if (catalog.rankAtLeast(save.rankId, city.unlockRank) && !save.unlockedCityIds.contains(city.id)) {
        save.unlockedCityIds.add(city.id);
      }
    }
  }

  bool canBuyCar(PlayerSave save, String carId) {
    final car = catalog.car(carId);
    if (save.ownedCarIds.contains(carId)) return false;
    if (!catalog.rankAtLeast(save.rankId, car.requiredRank)) return false;
    return save.credits >= car.price;
  }

  bool buyCar(PlayerSave save, String carId) {
    if (!canBuyCar(save, carId)) return false;
    final car = catalog.car(carId);
    save.credits -= car.price;
    save.ownedCarIds.add(carId);
    return true;
  }

  /// Rank still needed for a car's next level of an upgrade, or null when it is open.
  RankDef? upgradeLock(PlayerSave save, String carId, String categoryId) {
    final level = save.upgradesFor(carId)[categoryId] ?? 0;
    if (level >= catalog.levelRanks.length) return null;
    final need = catalog.levelRanks[level];
    return catalog.rankAtLeast(save.rankId, need) ? null : catalog.rank(need);
  }

  /// Why an event cannot be entered yet, or null when it can.
  String? raceLock(PlayerSave save, RaceDef race) {
    final city = catalog.city(race.cityId);
    final need = !save.unlockedCityIds.contains(race.cityId) && catalog.rankIndex(city.unlockRank) > catalog.rankIndex(race.requiredRank)
        ? city.unlockRank
        : race.requiredRank;
    if (canEnter(save, race)) return null;
    return 'Reach ${catalog.rank(need).name}';
  }

  /// Share of a city's events already won, 0 to 1.
  double cityCompletion(PlayerSave save, String cityId) {
    final events = catalog.races.where((r) => r.cityId == cityId);
    if (events.isEmpty) return 0;
    return events.where((r) => save.raceRecords[r.id]?['bestPosition'] == 1).length / events.length;
  }

  bool buyUpgrade(PlayerSave save, String carId, String categoryId) {
    if (!save.ownedCarIds.contains(carId)) return false;
    final cat = catalog.upgrades.firstWhere((c) => c.id == categoryId);
    final current = save.upgradesFor(carId)[categoryId] ?? 0;
    if (current >= cat.maxLevel || upgradeLock(save, carId, categoryId) != null) return false;
    final cost = cat.costForLevel(current + 1);
    if (save.credits < cost) return false;
    save.credits -= cost;
    save.upgrades.putIfAbsent(carId, () => {});
    save.upgrades[carId]![categoryId] = current + 1;
    return true;
  }

  /// Price of a customization part, or null when it does not exist.
  int? partPrice(String kind, String id) {
    const tables = {'wheels': 'wheels', 'spoiler': 'spoilers', 'kit': 'kits'};
    final parts = (catalog.customization[tables[kind]] as List? ?? []).cast<Map>();
    return (parts.where((p) => p['id'] == id).firstOrNull?['price'] as num?)?.toInt();
  }

  /// Fits a part, buying it for this car first when needed.
  bool equipPart(PlayerSave save, String carId, String kind, String id) {
    final price = partPrice(kind, id);
    if (price == null || !save.ownedCarIds.contains(carId)) return false;
    if (price > 0 && !save.ownsPart(carId, kind, id)) {
      if (save.credits < price) return false;
      save.credits -= price;
      save.ownedParts.add('$carId:$kind:$id');
    }
    save.customization.putIfAbsent(carId, () => {})[kind] = id;
    return true;
  }

  /// The next event worth entering: the first open race not yet won.
  RaceDef nextRace(PlayerSave save) {
    final open = catalog.races.where((r) => canEnter(save, r)).toList();
    return open.where((r) => save.raceRecords[r.id]?['bestPosition'] != 1).firstOrNull ?? open.lastOrNull ?? catalog.races.first;
  }

  bool canEnter(PlayerSave save, RaceDef race) =>
      catalog.rankAtLeast(save.rankId, race.requiredRank) && save.unlockedCityIds.contains(race.cityId);

  /// Records a free-drive token. Returns messages for anything it completed.
  List<String> collectToken(PlayerSave save, String tokenId) {
    final messages = <String>[];
    if (save.collectibles.contains(tokenId)) return messages;
    save.collectibles.add(tokenId);
    for (final m in catalog.missions.where((m) => m.type == 'collect')) {
      final found = save.collectibles.where((id) => id.startsWith('${m.cityId}_token')).length;
      if (found >= m.target) _completeMission(save, m, messages);
    }
    refreshProgress(save);
    return messages;
  }

  /// Adds free-drive distance to the career total and to today's challenge.
  List<String> addFreeDrive(PlayerSave save, double meters, {DateTime? now}) {
    final messages = <String>[];
    if (meters <= 0) return messages;
    save.freeDriveMeters += meters;
    final key = 'drive_${_day(now)}';
    final today = ((save.missions[key] as num?) ?? 0) + meters;
    save.missions[key] = today;
    _grantDaily(save, 'distance', now, messages, reached: today);
    refreshProgress(save);
    return messages;
  }

  static String _day(DateTime? now) => (now ?? DateTime.now()).toIso8601String().substring(0, 10);

  static String dailyKey(MissionDef daily, [DateTime? now]) =>
      daily.type == 'finish' ? 'daily_${_day(now)}' : 'daily_${daily.type}_${_day(now)}';

  void _grantDaily(PlayerSave save, String type, DateTime? now, List<String> messages, {num reached = 1}) {
    final day = _day(now);
    save.missions.removeWhere((key, _) => (key.startsWith('daily_') || key.startsWith('drive_')) && !key.endsWith(day));
    for (final daily in catalog.dailies.where((d) => d.type == type)) {
      final key = dailyKey(daily, now);
      if (save.missions[key] == true || reached < daily.target) continue;
      save.missions[key] = true;
      save.credits += daily.credits;
      save.reputation += daily.rep;
      messages.add('Daily: ${daily.name}');
    }
  }

  void _completeMission(PlayerSave save, MissionDef m, List<String> messages) {
    if (save.missions[m.id] == true) return;
    save.missions[m.id] = true;
    save.credits += m.credits;
    save.reputation += m.rep;
    messages.add('Mission: ${m.name}');
  }

  static String _betterMedal(String? a, String? b) {
    const order = ['none', 'bronze', 'silver', 'gold'];
    return order[max(0, max(order.indexOf(a ?? 'none'), order.indexOf(b ?? 'none')))];
  }

  RewardOutcome applyRaceResult(PlayerSave save, Map<String, dynamic> result) {
    final resultId = result['resultId'] as String?;
    if (resultId == null || resultId.isEmpty) {
      return RewardOutcome(
        applied: false,
        credits: 0,
        reputation: 0,
        rankId: save.rankId,
        unlockedCars: [],
        unlockedCities: [],
        messages: ['Missing result id'],
      );
    }
    if (save.claimedResultIds.contains(resultId)) {
      return RewardOutcome(
        applied: false,
        credits: 0,
        reputation: 0,
        rankId: save.rankId,
        unlockedCars: [],
        unlockedCities: [],
        messages: ['Reward already claimed'],
      );
    }

    final raceId = result['raceId'] as String?;
    final race = raceId == null ? null : catalog.races.where((r) => r.id == raceId).firstOrNull;
    final finished = result['finished'] == true;
    final position = (result['position'] as num?)?.toInt() ?? 99;
    var credits = 0;
    var rep = 0;
    final messages = <String>[];
    final unlockedCars = <String>[];
    final unlockedCities = <String>[];

    if (finished) save.racesFinished += 1;
    if (race != null && finished) {
      final posMul = position == 1
          ? 1.0
          : position == 2
              ? 0.7
              : position == 3
                  ? 0.5
                  : 0.25;
      credits = (race.purse * posMul).round();
      rep = (race.reputation * posMul).round();
      if (position == 1) {
        save.wins += 1;
        messages.add('Victory purse');
        if (race.unlockCarId != null && !save.ownedCarIds.contains(race.unlockCarId)) {
          save.ownedCarIds.add(race.unlockCarId!);
          unlockedCars.add(race.unlockCarId!);
          messages.add('Unlocked ${catalog.car(race.unlockCarId!).name}');
        }
      }
      // Best time, place and medal are separate records: a slow win still counts as a win.
      final prev = save.raceRecords[race.id] ?? const <String, dynamic>{};
      final timeMs = (result['timeMs'] as num?)?.toInt() ?? 0;
      save.raceRecords[race.id] = {
        'bestTimeMs': min(timeMs, (prev['bestTimeMs'] as num?)?.toInt() ?? timeMs),
        'bestPosition': min(position, (prev['bestPosition'] as num?)?.toInt() ?? position),
        'medal': _betterMedal(result['medal'] as String?, prev['medal'] as String?),
      };
    } else if (finished) {
      credits = 200;
      rep = 10;
    }

    save.credits += credits;
    save.reputation += rep;
    save.claimedResultIds.add(resultId);
    if (save.claimedResultIds.length > 80) {
      save.claimedResultIds.removeRange(0, save.claimedResultIds.length - 80);
    }

    if (finished) _progressChampionships(save, raceId, position, messages);
    _progressMissions(save, result, finished, position, messages);
    _achievements(save, messages);

    final beforeCities = {...save.unlockedCityIds};
    refreshProgress(save);
    for (final id in save.unlockedCityIds) {
      if (!beforeCities.contains(id)) {
        unlockedCities.add(id);
        messages.add('Unlocked ${catalog.city(id).name}');
      }
    }

    return RewardOutcome(
      applied: true,
      credits: credits,
      reputation: rep,
      rankId: save.rankId,
      unlockedCars: unlockedCars,
      unlockedCities: unlockedCities,
      messages: messages,
    );
  }

  void _progressChampionships(PlayerSave save, String? raceId, int position, List<String> messages) {
    if (raceId == null) return;
    for (final cup in catalog.championships) {
      if (!cup.raceIds.contains(raceId)) continue;
      final state = Map<String, dynamic>.from(save.championships[cup.id] as Map? ?? {'points': 0, 'done': <String>[]});
      final done = (state['done'] as List?)?.cast<String>() ?? <String>[];
      if (done.contains(raceId)) {
        save.championships[cup.id] = state;
        continue;
      }
      final pts = [10, 8, 6, 5, 4, 3, 2, 1];
      state['points'] = (state['points'] as int? ?? 0) + (position >= 1 && position <= 8 ? pts[position - 1] : 0);
      done.add(raceId);
      state['done'] = done;
      if (done.length >= cup.raceIds.length && state['claimed'] != true) {
        save.credits += cup.rewardCredits;
        save.reputation += cup.rewardRep;
        state['claimed'] = true;
        messages.add('${cup.name} complete');
      }
      save.championships[cup.id] = state;
    }
  }

  void _progressMissions(PlayerSave save, Map<String, dynamic> result, bool finished, int position, List<String> messages) {
    for (final m in catalog.missions) {
      switch (m.type) {
        case 'wins':
          if (save.wins >= m.target) _completeMission(save, m, messages);
          break;
        case 'no_nitro':
          if (finished && result['usedNitro'] != true) _completeMission(save, m, messages);
          break;
        case 'drift':
          if (((result['driftScore'] as num?) ?? 0) >= m.target) _completeMission(save, m, messages);
          break;
        case 'city_finish':
          final raceId = result['raceId'] as String?;
          if (finished && raceId != null) {
            final race = catalog.races.where((r) => r.id == raceId).firstOrNull;
            if (race?.cityId == m.cityId) _completeMission(save, m, messages);
          }
          break;
      }
    }

    if (!finished) return;
    _grantDaily(save, 'finish', null, messages);
    if (position <= 3) _grantDaily(save, 'podium', null, messages);
  }

  void _achievements(PlayerSave save, List<String> messages) {
    void grant(String id) {
      if (save.achievements.contains(id)) return;
      final def = catalog.achievements.where((a) => a.id == id).firstOrNull;
      if (def == null) return;
      save.achievements.add(id);
      save.credits += def.credits;
      messages.add('Achievement: ${def.name}');
    }

    if (save.profileName.isNotEmpty) grant('a_rookie');
    if (save.wins >= 1) grant('a_win');
    if (save.unlockedCityIds.length >= 2) grant('a_city');
    if (save.ownedCarIds.length >= 8) grant('a_eight');
    if (save.rankId == 'legend') grant('a_legend');
  }
}
