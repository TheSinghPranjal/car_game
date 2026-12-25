import 'dart:io';

import 'package:path_provider/path_provider.dart';

import 'save_store.dart';

SaveStore createStore() => FileSaveStore();

class FileSaveStore implements SaveStore {
  Future<File> _file(String key) async {
    final dir = await getApplicationDocumentsDirectory();
    return File('${dir.path}/street_rush_$key.json');
  }

  @override
  Future<String?> read(String key) async {
    final file = await _file(key);
    if (!await file.exists()) return null;
    return file.readAsString();
  }

  @override
  Future<void> write(String key, String value) async {
    final file = await _file(key);
    await file.writeAsString(value, flush: true);
  }

  @override
  Future<void> writeAtomic(String key, String value) async {
    final file = await _file(key);
    final tmp = File('${file.path}.tmp');
    await tmp.writeAsString(value, flush: true);
    // Renaming replaces the old save in one step, so there is never a moment without one.
    await tmp.rename(file.path);
  }

  @override
  Future<void> delete(String key) async {
    final file = await _file(key);
    if (await file.exists()) await file.delete();
  }
}
