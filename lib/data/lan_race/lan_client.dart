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

  Future<void> connect(String host, int port) async {
    _channel = WebSocketChannel.connect(Uri.parse('ws://$host:$port'));
    _channel!.stream.listen((raw) {
      final msg = jsonDecode(raw as String) as Map<String, dynamic>;
      if (msg['type'] == 'lobby') {
        _lobbyCtrl.add(LanLobby.fromJson(Map<String, dynamic>.from(msg['lobby'] as Map)));
      } else if (msg['type'] == 'start') {
        _startCtrl.add(LanLobby.fromJson(Map<String, dynamic>.from(msg['lobby'] as Map)));
      }
    });
  }

  void join(LanPlayer player) {
    _channel?.sink.add(jsonEncode({'type': 'join', 'player': player.toJson()}));
  }

  Future<void> close() async {
    await _channel?.sink.close();
    await _lobbyCtrl.close();
    await _startCtrl.close();
  }
}
