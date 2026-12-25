import 'save_store_stub.dart' if (dart.library.io) 'save_store_io.dart' if (dart.library.html) 'save_store_web.dart';

abstract class SaveStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> writeAtomic(String key, String value);
  Future<void> delete(String key);
}

SaveStore createSaveStore() => createStore();
