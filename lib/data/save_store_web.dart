import 'package:web/web.dart' as web;

import 'save_store.dart';

SaveStore createStore() => WebSaveStore();

class WebSaveStore implements SaveStore {
  @override
  Future<String?> read(String key) async => web.window.localStorage.getItem('street_rush_$key');

  @override
  Future<void> write(String key, String value) async {
    web.window.localStorage.setItem('street_rush_$key', value);
  }

  @override
  Future<void> writeAtomic(String key, String value) async {
    web.window.localStorage.setItem('street_rush_${key}_tmp', value);
    web.window.localStorage.setItem('street_rush_$key', value);
    web.window.localStorage.removeItem('street_rush_${key}_tmp');
  }

  @override
  Future<void> delete(String key) async {
    web.window.localStorage.removeItem('street_rush_$key');
  }
}
