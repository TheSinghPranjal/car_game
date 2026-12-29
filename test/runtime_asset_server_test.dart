import 'dart:convert';
import 'dart:io';

import 'package:car_race/bridge/runtime_asset_server.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeBundle extends CachingAssetBundle {
  @override
  Future<ByteData> load(String key) async {
    if (key == 'assets/runtime/textures/paving_color.webp') return ByteData(4);
    if (key != 'assets/runtime/js/main.js') throw StateError('missing $key');
    return ByteData.sublistView(utf8.encode('export {};'));
  }
}

void main() {
  test('asset paths stay inside the runtime folder', () {
    expect(RuntimeAssetServer.assetKey('/'), 'assets/runtime/index.html');
    expect(RuntimeAssetServer.assetKey('/js/main.js'), 'assets/runtime/js/main.js');
    expect(RuntimeAssetServer.assetKey('/../data/cars.json'), isNull);
    expect(RuntimeAssetServer.assetKey('/%2e%2e/data/cars.json'), isNull);
    expect(RuntimeAssetServer.assetKey('/js%2F..%2F..%2Fdata/cars.json'), isNull);
  });

  test('holding a race control cannot select its text', () {
    final css = File('assets/runtime/css/hud.css').readAsStringSync();
    expect(RegExp(r'^html \{[^}]*-webkit-user-select: none;[^}]* user-select: none;', multiLine: true).hasMatch(css), isTrue);
  });

  test('modules are served with a script type, and unknown files are 404', () async {
    final server = RuntimeAssetServer(bundle: _FakeBundle());
    final page = await server.start();
    addTearDown(server.stop);
    final client = HttpClient();
    addTearDown(() => client.close(force: true));

    final ok = await (await client.getUrl(page.resolve('/js/main.js'))).close();
    expect(ok.statusCode, 200);
    expect(ok.headers.contentType!.mimeType, 'text/javascript');
    expect(await utf8.decodeStream(ok), 'export {};');

    final texture = await (await client.getUrl(page.resolve('/textures/paving_color.webp'))).close();
    expect(texture.headers.contentType!.mimeType, 'image/webp');
    await texture.drain<void>();

    final missing = await (await client.getUrl(page.resolve('/js/nope.js'))).close();
    expect(missing.statusCode, 404);
  });
}
