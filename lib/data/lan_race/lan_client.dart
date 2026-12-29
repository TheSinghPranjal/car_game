import 'dart:async';
import 'dart:convert';

import 'package:web_socket_channel/web_socket_channel.dart';

import '../../domain/lan_race/lan_lobby.dart';

class LanClient {
  WebSocketChannel? _channel;
  final _lobbyCtrl = StreamController<LanLobby>.broadcast();
  final _startCtrl = StreamController<LanLobby>.broadcast();

  Stream<LanLobby> get lobbyStream => _lobbyCtrl.stream;
  Stream<LanLobby> get startStream => _startCtrl.stream;

  final _endCtrl = StreamController<String>.broadcast();

  /// Why the connection ended: `full`, `started` or `closed`.
  Stream<String> get endStream => _endCtrl.stream;

  /// Throws when the host cannot be reached.
  Future<void> connect(String host, int port) async {
    final channel = WebSocketChannel.connect(Uri(scheme: 'ws', host: host, port: port));
    await channel.ready.timeout(const Duration(seconds: 6));
    _channel = channel;
    channel.stream.listen((raw) {
      if (_lobbyCtrl.isClosed) return;
      try {
        final msg = jsonDecode(raw as String) as Map<String, dynamic>;
        if (msg['type'] == 'lobby') {
          _lobbyCtrl.add(LanLobby.fromJson(Map<String, dynamic>.from(msg['lobby'] as Map)));
        } else if (msg['type'] == 'start') {
          _startCtrl.add(LanLobby.fromJson(Map<String, dynamic>.from(msg['lobby'] as Map)));
        } else if (msg['type'] == 'rejected') {
          _endCtrl.add('${msg['reason']}');
        }
      } catch (_) {
        // Whatever sent this is not a Car Race 3D host.
      }
    }, onError: (_) {}, onDone: () {
      if (!_endCtrl.isClosed) _endCtrl.add('closed');
    });
  }

  void join(LanPlayer player) {
    _channel?.sink.add(jsonEncode({'type': 'join', 'player': player.toJson()}));
  }

  Future<void> close() async {
    unawaited(_channel?.sink.close());
    await _endCtrl.close();
    await _lobbyCtrl.close();
    await _startCtrl.close();
  }
}
