import 'dart:math';

import 'package:car_race/app/theme.dart';
import 'package:car_race/app_state.dart';
import 'package:car_race/bridge/runtime_host_io.dart';
import 'package:car_race/data/catalog.dart';
import 'package:car_race/data/player_save.dart';
import 'package:car_race/data/save_repository.dart';
import 'package:car_race/data/save_store_stub.dart';
import 'package:car_race/features/home/home_screen.dart';
import 'package:car_race/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

double _contrast(Color a, Color b) {
  final (x, y) = (a.computeLuminance(), b.computeLuminance());
  return (max(x, y) + 0.05) / (min(x, y) + 0.05);
}

void main() {
  late GameCatalog catalog;
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    catalog = await GameCatalog.load();
  });

  Future<ProviderContainer> launch(WidgetTester tester, SaveRepository repo) async {
    tester.view.physicalSize = const Size(1194, 834);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final container = ProviderContainer(overrides: [
      saveRepoProvider.overrideWithValue(repo),
      catalogProvider.overrideWith((ref) async => catalog),
      startThemeProvider.overrideWithValue(await savedThemeMode(repo)),
    ]);
    addTearDown(container.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: container, child: const StreetRushApp()));
    return container;
  }

  Color background(WidgetTester tester, Type page) => tester.element(find.byType(page)).rush.bg;

  testWidgets('the theme switches at once on every open screen, follows the system, and is kept', (tester) async {
    tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
    addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
    final store = MemorySaveStore();
    final repo = SaveRepository(store: store);
    await repo.write(PlayerSave.fresh()..profileName = 'Ash');
    await launch(tester, repo);
    await tester.pump(const Duration(milliseconds: 1600));
    await tester.pumpAndSettle();
    expect(background(tester, HomeScreen), RushPalette.dark.bg);

    tester.platformDispatcher.platformBrightnessTestValue = Brightness.light;
    await tester.pump();
    expect(background(tester, HomeScreen), RushPalette.light.bg);

    await tester.tap(find.byTooltip('Settings'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Dark'));
    await tester.pump();
    await tester.pump();
    expect(tester.element(find.text('Quality')).rush, RushPalette.dark);
    expect(tester.widget<Text>(find.text('Quality')).style!.color, RushPalette.dark.snow);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();
    expect(background(tester, HomeScreen), RushPalette.dark.bg);
    expect(tester.widget<Text>(find.text('Your car')).style!.color, RushPalette.dark.muted);

    // A new launch opens in the chosen theme, although the system is light.
    expect(await savedThemeMode(SaveRepository(store: store)), ThemeMode.dark);
  });

  test('saves from before themes, and unknown values, follow the system', () async {
    final store = MemorySaveStore();
    final repo = SaveRepository(store: store);
    await repo.write(PlayerSave.fresh()..settings.remove('themeMode'));
    expect(await savedThemeMode(repo), ThemeMode.system);
    await repo.write(PlayerSave.fresh()..settings['themeMode'] = 'sepia');
    expect(await savedThemeMode(repo), ThemeMode.system);
  });

  test('text is readable in both themes', () {
    for (final p in [RushPalette.dark, RushPalette.light]) {
      for (final back in [p.bg, p.panel]) {
        for (final ink in [p.snow, p.muted, p.electric, p.amber, p.green]) {
          expect(_contrast(ink, back), greaterThan(4.5), reason: '${p.brightness} $ink on $back');
        }
      }
      expect(_contrast(p.bg, p.electric), greaterThan(4.5), reason: 'button text');
    }
  });

  test('the race page can only open its own server', () {
    final page = Uri.parse('http://127.0.0.1:5000/index.html');
    expect(isRuntimePage('http://127.0.0.1:5000/index.html?x=1', page), isTrue);
    expect(isRuntimePage('http://127.0.0.1:6000/', page), isFalse);
    expect(isRuntimePage('https://127.0.0.1:5000/', page), isFalse);
    expect(isRuntimePage('https://example.com/', page), isFalse);
  });
}
