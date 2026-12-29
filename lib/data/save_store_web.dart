import 'package:web/web.dart' as web;

import 'save_store.dart';

SaveStore createStore() => WebSaveStore();

class WebSaveStore implements SaveStore {
  @override
  Future<String?> read(String key) async {
    final storage = web.window.localStorage;
    final saved = storage.getItem('car_race_3d_$key');
    if (saved != null) return saved;
    // Saves made before the game was renamed move to the new name the first time they are read.
    final old = storage.getItem('street_rush_$key');
    if (old == null) return null;
    storage.setItem('car_race_3d_$key', old);
    storage.removeItem('street_rush_$key');
    return old;
  }

  @override
  Future<void> write(String key, String value) async {
    web.window.localStorage.setItem('car_race_3d_$key', value);
  }

  @override
  Future<void> writeAtomic(String key, String value) async {
    web.window.localStorage.setItem('car_race_3d_${key}_tmp', value);
    web.window.localStorage.setItem('car_race_3d_$key', value);
    web.window.localStorage.removeItem('car_race_3d_${key}_tmp');
  }

  @override
  Future<void> delete(String key) async {
    web.window.localStorage.removeItem('street_rush_$key');
    web.window.localStorage.removeItem('car_race_3d_$key');
  }
}
