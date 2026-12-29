import 'package:car_race/app/theme.dart';
import 'package:car_race/app_state.dart';
import 'package:car_race/data/catalog.dart';
import 'package:car_race/data/player_save.dart';
import 'package:car_race/data/save_repository.dart';
import 'package:car_race/data/save_store_stub.dart';
import 'package:car_race/domain/career_service.dart';
import 'package:car_race/features/career/career_screen.dart';
import 'package:car_race/features/garage/garage_screen.dart';
import 'package:car_race/features/garage/shop_screen.dart';
import 'package:car_race/features/home/home_screen.dart';
import 'package:car_race/features/lan_race/lan_screens.dart';
import 'package:car_race/features/onboarding/onboarding.dart';
import 'package:car_race/features/race/results_view.dart';
import 'package:car_race/features/settings/settings_screen.dart';
import 'package:car_race/features/world/city_screen.dart';
import 'package:car_race/features/world/event_screen.dart';
import 'package:car_race/features/world/world_screen.dart';
import 'package:car_race/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

const phone = Size(667, 375);
const tablet = Size(1194, 834);

void main() {
  late GameCatalog catalog;

  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    catalog = await GameCatalog.load();
  });

  Future<ProviderContainer> show(WidgetTester tester, Widget? page, {Size size = phone, PlayerSave? save, RushPalette palette = RushPalette.dark}) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final repo = SaveRepository(store: MemorySaveStore());
    if (save != null) await repo.write(save);
    final container = ProviderContainer(overrides: [
      saveRepoProvider.overrideWithValue(repo),
      catalogProvider.overrideWith((ref) async => catalog),
    ]);
    addTearDown(container.dispose);
    if (page == null) {
      await tester.pumpWidget(UncontrolledProviderScope(container: container, child: const StreetRushApp()));
      return container;
    }
    container.read(gameProvider);
    await tester.pump();
    await tester.pump();
    expect(container.read(gameProvider).save, isNotNull);
    await tester.pumpWidget(UncontrolledProviderScope(container: container, child: MaterialApp(theme: Rush.theme(palette), home: page)));
    await tester.pump(const Duration(milliseconds: 400));
    return container;
  }

  PlayerSave driver({int credits = 5000}) => PlayerSave.fresh()
    ..profileName = 'Test Driver With Long Name'
    ..credits = credits;

  testWidgets('a new player goes from splash to a named career', (tester) async {
    final container = await show(tester, null);
    expect(find.text('STREET RUSH 3D'), findsOneWidget);
    expect(find.text('by "The Lazy Bear Club"'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1600));
    await tester.pumpAndSettle();
    expect(find.text('New career'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Ash');
    await tester.ensureVisible(find.text('Start career'));
    await tester.tap(find.text('Start career'));
    await tester.pumpAndSettle();
    expect(find.text('How to play'), findsOneWidget);
    await tester.tap(find.text('Got it'));
    await tester.pumpAndSettle();
    expect(find.text('Ash'), findsOneWidget);
    expect(container.read(gameProvider).save!.profileName, 'Ash');
  });

  final pages = <String, Widget Function()>{
    'home': HomeScreen.new,
    'world': WorldScreen.new,
    'city': () => const CityScreen(cityId: 'neon_bay'),
    'event': () => const EventScreen(raceId: 'nb_harbor_circuit'),
    'garage car': GarageScreen.new,
    'garage upgrades': () => const GarageScreen(tab: GarageTab.upgrades),
    'garage style': () => const GarageScreen(tab: GarageTab.style),
    'garage locked car': () => const GarageScreen(carId: 'titan_x'),
    'shop': ShopScreen.new,
    'settings': SettingsScreen.new,
    'friends': LanHubScreen.new,
    'tutorial': TutorialScreen.new,
    for (final tab in CareerTab.values) 'career ${tab.name}': () => CareerScreen(tab: tab),
    'results': () => Scaffold(
          body: ResultsView(
            cityId: 'neon_bay',
            title: 'Harbor Circuit',
            result: const {'finished': true, 'position': 1, 'timeMs': 83456, 'medal': 'gold', 'mode': 'circuit', 'topSpeed': 201, 'collisions': 2},
            outcome: RewardOutcome(applied: true, credits: 1200, reputation: 90, rankId: 'street_driver', unlockedCars: ['street_mini'], unlockedCities: ['desert_run'], messages: ['Mission complete']),
            oldRank: 'rookie',
            oldBestMs: 90000,
            onAgain: () {},
          ),
        ),
  };
  for (final MapEntry(key: name, value: page) in pages.entries) {
    for (final size in [phone, tablet]) {
      testWidgets('$name fits ${size.width.round()}×${size.height.round()}', (tester) async {
        // Any overflow or build error fails the test.
        await show(tester, page(), size: size, save: driver());
        expect(tester.takeException(), isNull);
      });
    }
    testWidgets('$name fits in the light theme', (tester) async {
      await show(tester, page(), save: driver(), palette: RushPalette.light);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('home explains the next race and leads to it', (tester) async {
    final container = await show(tester, const HomeScreen(), save: driver());
    final race = CareerService(catalog).nextRace(container.read(gameProvider).save!);
    expect(find.text('Your first race'), findsOneWidget);
    expect(find.text(race.name), findsOneWidget);
    expect(find.text(modeRules[race.mode]!), findsOneWidget);
    await tester.tap(find.text('Race'));
    await tester.pumpAndSettle();
    expect(find.byType(EventScreen), findsOneWidget);
  });

  testWidgets('every settings section opens', (tester) async {
    await show(tester, const SettingsScreen(), save: driver());
    for (final name in ['Controls', 'Driving and view', 'Sound', 'Saved career', 'About']) {
      await tester.ensureVisible(find.text(name));
      await tester.tap(find.text(name));
      await tester.pump(const Duration(milliseconds: 300));
      expect(tester.takeException(), isNull, reason: name);
    }
  });

  testWidgets('an upgrade is confirmed, charged once and kept', (tester) async {
    final container = await show(tester, const GarageScreen(tab: GarageTab.upgrades), size: tablet, save: driver());
    final cost = catalog.upgrades.firstWhere((u) => u.id == 'engine').costForLevel(1);
    await tester.tap(find.text('Upgrade for ${credits(cost)}'));
    await tester.pump(const Duration(milliseconds: 400));
    expect(container.read(gameProvider).save!.credits, 5000, reason: 'nothing is charged before confirming');
    // Two quick taps on the same confirmation.
    await tester.tap(find.text('Upgrade'));
    await tester.tap(find.text('Upgrade'), warnIfMissed: false);
    await tester.pump(const Duration(milliseconds: 600));
    final save = container.read(gameProvider).save!;
    expect(save.upgradesFor(save.activeCarId)['engine'], 1);
    expect(save.credits, 5000 - cost);
  });
}
