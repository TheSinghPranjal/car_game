import 'package:car_race/data/catalog.dart';
import 'package:car_race/data/player_save.dart';
import 'package:car_race/data/save_codec.dart';
import 'package:car_race/domain/career_service.dart';
import 'package:car_race/domain/upgrade_math.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late GameCatalog catalog;

  setUpAll(() async {
    catalog = await GameCatalog.load();
  });

  test('catalog has 24 original cars and 10 cities', () {
    expect(catalog.cars.length, 24);
    expect(catalog.cities.length, 10);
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
}
