import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;

import 'data/catalog.dart';
import 'data/player_save.dart';
import 'data/save_repository.dart';
import 'domain/career_service.dart';

final catalogProvider = FutureProvider<GameCatalog>((ref) => GameCatalog.load());

final saveRepoProvider = Provider<SaveRepository>((ref) => SaveRepository());

final gameProvider = StateNotifierProvider<GameController, GameState>((ref) {
  return GameController(ref);
});

ThemeMode _themeMode(Object? setting) => ThemeMode.values.asNameMap()[setting] ?? ThemeMode.system;

/// The saved theme, read before the first frame so the splash never flashes the wrong one.
Future<ThemeMode> savedThemeMode(SaveRepository repo) async {
  try {
    return _themeMode((await repo.load()).settings['themeMode']);
  } catch (_) {
    // `boot` reads the save again and reports the problem on the splash screen.
    return ThemeMode.system;
  }
}

/// What the app opens with, until the save itself has loaded.
final startThemeProvider = Provider<ThemeMode>((ref) => ThemeMode.system);

final themeModeProvider = Provider<ThemeMode>((ref) {
  final settings = ref.watch(gameProvider).save?.settings;
  return settings == null ? ref.watch(startThemeProvider) : _themeMode(settings['themeMode']);
});

class GameState {
  GameState({this.catalog, this.save, this.loading = true, this.error});
  final GameCatalog? catalog;
  final PlayerSave? save;
  final bool loading;
  final String? error;

  GameState copyWith({GameCatalog? catalog, PlayerSave? save, bool? loading, String? error}) {
    return GameState(
      catalog: catalog ?? this.catalog,
      save: save ?? this.save,
      loading: loading ?? this.loading,
      error: error,
    );
  }
}

class GameController extends StateNotifier<GameState> {
  GameController(this.ref) : super(GameState()) {
    boot();
  }

  final Ref ref;

  CareerService? get career => state.catalog == null ? null : CareerService(state.catalog!);

  Future<void> boot() async {
    try {
      final catalog = await ref.read(catalogProvider.future);
      final save = await ref.read(saveRepoProvider).load();
      CareerService(catalog).refreshProgress(save);
      state = GameState(catalog: catalog, save: save, loading: false);
    } catch (e) {
      state = GameState(loading: false, error: '$e');
    }
  }

  Future<void> retryBoot() {
    ref.invalidate(catalogProvider);
    state = GameState();
    return boot();
  }

  Future<void> persist() async {
    final save = state.save;
    if (save == null) return;
    await ref.read(saveRepoProvider).write(save);
    state = state.copyWith(save: save);
  }

  Future<void> createProfile(String name) async {
    final save = state.save!;
    save.profileName = name.trim().isEmpty ? 'Rookie' : name.trim();
    career?.refreshProgress(save);
    await persist();
  }

  Future<void> selectCar(String id) async {
    final save = state.save!;
    if (!save.ownedCarIds.contains(id)) return;
    save.activeCarId = id;
    await persist();
  }

  Future<bool> buyCar(String id) async {
    final ok = career!.buyCar(state.save!, id);
    if (ok) await persist();
    return ok;
  }

  Future<bool> buyUpgrade(String carId, String categoryId) async {
    final ok = career!.buyUpgrade(state.save!, carId, categoryId);
    if (ok) await persist();
    return ok;
  }

  Future<void> setCustomization(String carId, String key, String value) async {
    final save = state.save!;
    if (!save.ownedCarIds.contains(carId)) return;
    save.customization.putIfAbsent(carId, () => {})[key] = value;
    await persist();
  }

  /// Fits a wheel, spoiler or body kit, buying it first when needed.
  Future<bool> equipPart(String carId, String kind, String id) async {
    final ok = career!.equipPart(state.save!, carId, kind, id);
    if (ok) await persist();
    return ok;
  }

  Future<List<String>> collectToken(String id) async {
    final messages = career!.collectToken(state.save!, id);
    await persist();
    return messages;
  }

  Future<void> addFreeDrive(double meters) async {
    if (meters <= 0) return;
    career!.addFreeDrive(state.save!, meters);
    await persist();
  }

  Future<void> updateSettings(Map<String, dynamic> patch) async {
    state.save!.settings.addAll(patch);
    await persist();
  }

  Future<RewardOutcome> applyResult(Map<String, dynamic> result) async {
    final outcome = career!.applyRaceResult(state.save!, result);
    await persist();
    return outcome;
  }

  Future<void> resetCareer() async {
    await ref.read(saveRepoProvider).reset();
    final fresh = PlayerSave.fresh();
    state = state.copyWith(save: fresh);
    await persist();
  }
}
