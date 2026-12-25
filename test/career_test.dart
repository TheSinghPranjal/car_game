import 'package:car_race/data/catalog.dart';
import 'package:car_race/data/player_save.dart';
import 'package:car_race/data/save_codec.dart';
import 'package:car_race/data/save_repository.dart';
import 'package:car_race/data/save_store_stub.dart';
import 'package:car_race/domain/career_service.dart';
import 'package:car_race/domain/performance.dart';
import 'package:car_race/domain/upgrade_math.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late GameCatalog catalog;

  setUpAll(() async {
    catalog = await GameCatalog.load();
  });

  test('catalog has 24 original cars and 8 cities', () {
    expect(catalog.cars.length, 24);
    expect(catalog.cities.length, 8);
    expect(catalog.tracks.length, greaterThanOrEqualTo(20));
    expect(catalog.races.length, greaterThanOrEqualTo(30));
    expect(catalog.upgrades.length, 7);
    for (final city in catalog.cities) {
      expect(catalog.tracks.where((t) => t.cityId == city.id).length, greaterThanOrEqualTo(2));
    }
    for (final race in catalog.races) {
      expect(catalog.tracks.any((t) => t.id == race.trackId), isTrue);
    }
  });

  test('engine upgrades raise power', () {
    final hatch = catalog.car('city_hatch');
    final tuned = applyUpgrades(base: hatch.stats, levels: {'engine': 5}, categories: catalog.upgrades);
    expect(tuned.powerHp, greaterThan(hatch.stats.powerHp));
  });

  test('weight upgrades reduce mass', () {
    final hatch = catalog.car('city_hatch');
    final tuned = applyUpgrades(base: hatch.stats, levels: {'weight': 5}, categories: catalog.upgrades);
    expect(tuned.massKg, lessThan(hatch.stats.massKg));
  });

  test('buying a car spends credits once', () {
    final save = PlayerSave.fresh()..credits = 20000;
    save.rankId = 'street_driver';
    final career = CareerService(catalog);
    expect(career.buyCar(save, 'street_mini'), isTrue);
    final credits = save.credits;
    expect(career.buyCar(save, 'street_mini'), isFalse);
    expect(save.credits, credits);
    expect(save.ownedCarIds, contains('street_mini'));
  });

  test('race rewards cannot be claimed twice', () {
    final save = PlayerSave.fresh();
    final career = CareerService(catalog);
    final result = {
      'resultId': 's1:1000',
      'raceId': 'nb_intro_sprint',
      'finished': true,
      'position': 1,
      'timeMs': 1000,
      'usedNitro': false,
      'driftScore': 0,
    };
    final first = career.applyRaceResult(save, result);
    final credits = save.credits;
    final second = career.applyRaceResult(save, result);
    expect(first.applied, isTrue);
    expect(first.credits, greaterThan(0));
    expect(second.applied, isFalse);
    expect(save.credits, credits);
  });

  test('reputation raises rank and unlocks cities', () {
    final save = PlayerSave.fresh()..reputation = 400;
    CareerService(catalog).refreshProgress(save);
    expect(save.rankId, 'street_driver');
    expect(save.unlockedCityIds, contains('dust_valley'));
  });

  test('save codec detects corruption', () {
    final encoded = encodeSave(PlayerSave.fresh().toJson());
    expect(decodeSave(encoded), isNotNull);
    expect(decodeSave(encoded.replaceFirst('2500', '9999')), isNull);
  });

  Map<String, dynamic> result(String id, {String race = 'nb_intro_sprint', bool finished = true, int position = 1, int timeMs = 1000, String medal = 'none'}) => {
        'resultId': id,
        'raceId': race,
        'finished': finished,
        'position': position,
        'timeMs': timeMs,
        'medal': medal,
        'usedNitro': true,
        'driftScore': 0,
      };

  test('a race that was not finished earns no championship points', () {
    final save = PlayerSave.fresh();
    final career = CareerService(catalog);
    final cup = catalog.championships.first;
    career.applyRaceResult(save, result('x', race: cup.raceIds.first, finished: false));
    expect(save.championships[cup.id], isNull);
    career.applyRaceResult(save, result('y', race: cup.raceIds.first));
    expect((save.championships[cup.id] as Map)['points'], 10);
  });

  test('best place, time and medal are kept separately', () {
    final save = PlayerSave.fresh();
    final career = CareerService(catalog);
    career.applyRaceResult(save, result('1', position: 1, timeMs: 5000, medal: 'silver'));
    career.applyRaceResult(save, result('2', position: 3, timeMs: 4000));
    final record = save.raceRecords['nb_intro_sprint']!;
    expect(record, {'bestTimeMs': 4000, 'bestPosition': 1, 'medal': 'silver'});
  });

  test('the next race moves on after a win', () {
    final save = PlayerSave.fresh();
    final career = CareerService(catalog)..refreshProgress(save);
    final first = career.nextRace(save);
    career.applyRaceResult(save, result('1', race: first.id));
    expect(career.nextRace(save).id, isNot(first.id));
  });

  test('each daily pays once a day', () {
    final save = PlayerSave.fresh();
    final career = CareerService(catalog);
    expect(career.applyRaceResult(save, result('1')).messages.where((m) => m.startsWith('Daily')), hasLength(2));
    expect(career.applyRaceResult(save, result('2')).messages.where((m) => m.startsWith('Daily')), isEmpty);
    final monday = DateTime(2026, 3, 2);
    expect(career.addFreeDrive(save, 1500, now: monday), isEmpty);
    expect(career.addFreeDrive(save, 600, now: monday), ['Daily: Free Roam']);
    expect(career.addFreeDrive(save, 2100, now: monday), isEmpty);
    expect(career.addFreeDrive(save, 2100, now: DateTime(2026, 3, 3)), ['Daily: Free Roam']);
    expect(save.freeDriveMeters, 6300);
  });

  test('three bay tokens complete the token mission once', () {
    final save = PlayerSave.fresh();
    final career = CareerService(catalog);
    career.collectToken(save, 'neon_bay_token_1');
    career.collectToken(save, 'neon_bay_token_1');
    career.collectToken(save, 'neon_bay_token_2');
    expect(save.missions['m_collect'], isNull);
    expect(career.collectToken(save, 'neon_bay_token_3'), ['Mission: Bay Tokens']);
  });

  test('parts are bought once and then refitted free', () {
    final save = PlayerSave.fresh()..credits = 1700;
    final career = CareerService(catalog);
    expect(career.equipPart(save, 'city_hatch', 'spoiler', 'gt'), isTrue);
    expect(save.credits, 100);
    expect(career.equipPart(save, 'city_hatch', 'spoiler', 'none'), isTrue);
    expect(career.equipPart(save, 'city_hatch', 'spoiler', 'gt'), isTrue);
    expect(save.credits, 100);
    expect(career.equipPart(save, 'city_hatch', 'kit', 'wide'), isFalse);
    expect(save.lookFor('city_hatch')['kit'], isNull);
  });

  test('older saves gain new settings and keep fitted parts', () {
    final json = PlayerSave.fresh().toJson()
      ..remove('ownedParts')
      ..['settings'] = {'masterVolume': 0.2}
      ..['customization'] = {
        'city_hatch': {'spoiler': 'gt'},
      };
    final save = PlayerSave.fromJson(json);
    expect(save.settings['masterVolume'], 0.2);
    expect(save.settings['dayNightCycle'], isTrue);
    expect(save.ownsPart('city_hatch', 'spoiler', 'gt'), isTrue);
  });

  test('overlapping saves keep the newest', () async {
    final repo = SaveRepository(store: MemorySaveStore());
    final save = PlayerSave.fresh();
    final writes = [
      for (var i = 1; i <= 5; i++) repo.write(save..credits = i),
    ];
    await Future.wait(writes);
    expect((await repo.load()).credits, 5);
  });

  test('later upgrade levels wait for a rank', () {
    final career = CareerService(catalog);
    final save = PlayerSave.fresh()..credits = 1000000;
    final car = save.activeCarId;
    expect(career.buyUpgrade(save, car, 'engine'), isTrue);
    expect(career.buyUpgrade(save, car, 'engine'), isTrue);
    final credits = save.credits;
    expect(career.upgradeLock(save, car, 'engine')?.id, 'street_driver');
    expect(career.buyUpgrade(save, car, 'engine'), isFalse);
    expect(save.credits, credits);
    save.rankId = 'street_driver';
    expect(career.buyUpgrade(save, car, 'engine'), isTrue);
  });

  test('garage figures match the race physics', () {
    // Measured by driving assets/runtime/js/physics.js in a straight line: top km/h, 0-100 s, 100-0 m.
    const engine = {
      'city_hatch': (177, 7.98, 47),
      'falcon_gt': (228, 5.02, 37),
      'titan_x': (423, 2.55, 29),
      'trail_beast': (218, 5.40, 41),
      'turbo_slide': (271, 2.88, 37),
    };
    for (final MapEntry(key: id, value: (top, to100, brake)) in engine.entries) {
      final p = CarPerformance.of(catalog.car(id).stats);
      expect(p.topKmh, closeTo(top, top * 0.03), reason: '$id top speed');
      expect(p.to100, closeTo(to100, to100 * 0.08), reason: '$id 0-100');
      expect(p.brakeMetres, closeTo(brake, brake * 0.08), reason: '$id braking');
    }
  });
}
