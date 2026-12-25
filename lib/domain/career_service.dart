import '../data/catalog.dart';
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

  bool buyUpgrade(PlayerSave save, String carId, String categoryId) {
    if (!save.ownedCarIds.contains(carId)) return false;
    final cat = catalog.upgrades.firstWhere((c) => c.id == categoryId);
    final current = save.upgradesFor(carId)[categoryId] ?? 0;
    if (current >= cat.maxLevel) return false;
    final cost = cat.costForLevel(current + 1);
    if (save.credits < cost) return false;
    save.credits -= cost;
    save.upgrades.putIfAbsent(carId, () => {});
    save.upgrades[carId]![categoryId] = current + 1;
    return true;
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
      final prev = save.raceRecords[race.id];
      final timeMs = (result['timeMs'] as num?)?.toInt() ?? 0;
      if (prev == null || timeMs < ((prev['bestTimeMs'] as num?)?.toInt() ?? 1 << 30)) {
        save.raceRecords[race.id] = {
          'bestTimeMs': timeMs,
          'bestPosition': position,
          'medal': result['medal'],
        };
      }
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

    _progressChampionships(save, raceId, position, messages);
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
    void complete(MissionDefLike m) {
      if (save.missions[m.id] == true) return;
      save.missions[m.id] = true;
      save.credits += m.credits;
      save.reputation += m.rep;
      messages.add('Mission: ${m.name}');
    }

    for (final m in catalog.missions) {
      switch (m.type) {
        case 'wins':
          if (save.wins >= m.target) complete(MissionDefLike.from(m));
          break;
        case 'no_nitro':
          if (finished && result['usedNitro'] != true) complete(MissionDefLike.from(m));
          break;
        case 'drift':
          if (((result['driftScore'] as num?) ?? 0) >= m.target) complete(MissionDefLike.from(m));
          break;
        case 'city_finish':
          final raceId = result['raceId'] as String?;
          if (finished && raceId != null) {
            final race = catalog.races.where((r) => r.id == raceId).firstOrNull;
            if (race?.cityId == m.cityId) complete(MissionDefLike.from(m));
          }
          break;
      }
    }

    final day = DateTime.now().toIso8601String().substring(0, 10);
    final dailyKey = 'daily_$day';
    if (save.missions[dailyKey] == true) return;
    if (finished) {
      final daily = catalog.dailies.first;
      save.credits += daily.credits;
      save.reputation += daily.rep;
      save.missions[dailyKey] = true;
      messages.add('Daily challenge complete');
    }
    if (position <= 3 && finished) {
      // podium daily is granted with the same daily lock to avoid double dipping in v1
    }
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

class MissionDefLike {
  MissionDefLike(this.id, this.name, this.credits, this.rep);
  final String id;
  final String name;
  final int credits;
  final int rep;
  factory MissionDefLike.from(dynamic m) => MissionDefLike(m.id as String, m.name as String, m.credits as int, m.rep as int);
}
