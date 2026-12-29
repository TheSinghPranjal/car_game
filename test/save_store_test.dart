import 'dart:io';

import 'package:car_race/data/save_store_io.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late Directory dir;
  setUp(() => dir = Directory.systemTemp.createTempSync('car_race_saves'));
  tearDown(() => dir.deleteSync(recursive: true));

  test('a save from before the rename is kept and moved to the new name', () async {
    final old = File('${dir.path}/street_rush_profile.json')..writeAsStringSync('old progress');
    final store = FileSaveStore(directory: dir);
    expect(await Future.wait([store.read('profile'), store.read('profile')]), ['old progress', 'old progress']);
    expect(old.existsSync(), isFalse);
    expect(File('${dir.path}/car_race_3d_profile.json').readAsStringSync(), 'old progress');
  });

  test('a newer save is never replaced by an old one', () async {
    File('${dir.path}/street_rush_profile.json').writeAsStringSync('old');
    File('${dir.path}/car_race_3d_profile.json').writeAsStringSync('new');
    expect(await FileSaveStore(directory: dir).read('profile'), 'new');
  });

  test('a deleted save does not come back', () async {
    File('${dir.path}/street_rush_profile.json').writeAsStringSync('old');
    final store = FileSaveStore(directory: dir);
    await store.delete('profile');
    expect(await store.read('profile'), isNull);
    await store.writeAtomic('profile', 'fresh');
    expect(await store.read('profile'), 'fresh');
  });
}
