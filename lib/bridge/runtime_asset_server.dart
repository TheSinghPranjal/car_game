import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Serves the bundled racing runtime over loopback HTTP.
///
/// The runtime is built from ES modules and `fetch`, both of which browsers
/// refuse to load from `file://`, so a WebView cannot open the asset directly.
/// Only files under `assets/runtime/` are reachable, and only from this device.
class RuntimeAssetServer {
  RuntimeAssetServer({AssetBundle? bundle}) : _bundle = bundle ?? rootBundle;

  static const root = 'assets/runtime/';

  final AssetBundle _bundle;
  HttpServer? _server;

  static const _types = {
    'html': 'text/html; charset=utf-8',
    'js': 'text/javascript; charset=utf-8',
    'css': 'text/css; charset=utf-8',
    'json': 'application/json; charset=utf-8',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'webp': 'image/webp',
  };

  Future<Uri> start() async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    _server = server;
    server.listen(_handle, onError: (Object e) => debugPrint('Runtime server: $e'));
    return Uri.parse('http://127.0.0.1:${server.port}/index.html');
  }

  /// Maps a request path to an asset key, or null when it points outside the runtime.
  static String? assetKey(String path) {
    final String decoded;
    try {
      decoded = Uri.decodeComponent(path);
    } catch (_) {
      return null;
    }
    final parts = decoded.split('/').where((p) => p.isNotEmpty).toList();
    if (parts.any((p) => p == '..' || p == '.' || p.contains(r'\'))) return null;
    return '$root${parts.isEmpty ? 'index.html' : parts.join('/')}';
  }

  Future<void> _handle(HttpRequest request) async {
    final response = request.response;
    try {
      final key = assetKey(request.uri.path);
      if (key == null || (request.method != 'GET' && request.method != 'HEAD')) {
        response.statusCode = HttpStatus.forbidden;
      } else {
        final data = await _bundle.load(key);
        response.headers
          ..set(HttpHeaders.contentTypeHeader, _types[key.split('.').last] ?? 'application/octet-stream')
          ..set(HttpHeaders.cacheControlHeader, 'no-store');
        response.contentLength = data.lengthInBytes;
        if (request.method == 'GET') response.add(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes));
      }
    } catch (_) {
      // An asset that is not in the bundle.
      try {
        response.statusCode = HttpStatus.notFound;
      } catch (_) {}
    }
    try {
      await response.close();
    } catch (_) {
      // The page went away mid-download.
    }
  }

  Future<void> stop() async {
    await _server?.close(force: true);
    _server = null;
  }
}
