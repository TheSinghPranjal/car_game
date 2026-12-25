import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'data/catalog.dart';
import 'data/player_save.dart';
import 'data/save_repository.dart';
import 'domain/career_service.dart';

final catalogProvider = FutureProvider<GameCatalog>((ref) => GameCatalog.load());

final saveRepoProvider = Provider<SaveRepository>((ref) => SaveRepository());

final gameProvider = StateNotifierProvider<GameController, GameState>((ref) {
  return GameController(ref);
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

  Future<bool> buyUpgrade(String categoryId) async {
    final ok = career!.buyUpgrade(state.save!, state.save!.activeCarId, categoryId);
    if (ok) await persist();
    return ok;
  }

  Future<void> setCustomization(String key, String value) async {
    final save = state.save!;
    save.customization.putIfAbsent(save.activeCarId, () => {});
    save.customization[save.activeCarId]![key] = value;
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
