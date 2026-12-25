import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../../domain/lan_race/lan_lobby.dart';
import 'lan_protocol.dart';

class LanHostServer {
  LanHostServer(this.lobby);

  final LanLobby lobby;
  HttpServer? _server;
  RawDatagramSocket? _beacon;
  Timer? _beaconTimer;
  final _clients = <WebSocket>{};
  final _lobbyCtrl = StreamController<LanLobby>.broadcast();

  Stream<LanLobby> get lobbyStream => _lobbyCtrl.stream;
  String? hostAddress;
  int get port => LanProtocol.wsPort;

  Future<void> start() async {
    hostAddress = await localHotspotAddress();
    _server = await HttpServer.bind(InternetAddress.anyIPv4, LanProtocol.wsPort);
    _server!.listen((request) async {
      if (WebSocketTransformer.isUpgradeRequest(request)) {
        final socket = await WebSocketTransformer.upgrade(request);
        _clients.add(socket);
        socket.listen(
          (raw) => _onMessage(socket, raw),
          onDone: () => _clients.remove(socket),
        );
        _send(socket, {'type': 'lobby', 'lobby': lobby.toJson()});
      } else {
        request.response.statusCode = 200;
        request.response.write('STREET RUSH LAN');
        await request.response.close();
      }
    });
    await _startBeacon();
    _lobbyCtrl.add(lobby);
  }

  void _onMessage(WebSocket socket, dynamic raw) {
    try {
      final msg = jsonDecode(raw as String) as Map<String, dynamic>;
      switch (msg['type']) {
        case 'join':
          final player = LanPlayer.fromJson(Map<String, dynamic>.from(msg['player'] as Map));
          lobby.addPlayer(player);
          _broadcast({'type': 'lobby', 'lobby': lobby.toJson()});
          _lobbyCtrl.add(lobby);
          break;
        case 'pose':
        case 'hello':
        case 'finish':
          _broadcast(msg, except: socket);
          break;
      }
    } catch (_) {}
  }

  void updateLobby() {
    _broadcast({'type': 'lobby', 'lobby': lobby.toJson()});
    _lobbyCtrl.add(lobby);
  }

  Future<void> broadcastStart() async {
    lobby.started = true;
    _broadcast({'type': 'start', 'lobby': lobby.toJson()});
    _lobbyCtrl.add(lobby);
  }

  void _broadcast(Map<String, dynamic> msg, {WebSocket? except}) {
    final raw = jsonEncode(msg);
    for (final client in _clients) {
      if (client != except) client.add(raw);
    }
  }

  void _send(WebSocket socket, Map<String, dynamic> msg) => socket.add(jsonEncode(msg));

  Future<void> _startBeacon() async {
    _beacon = await RawDatagramSocket.bind(InternetAddress.anyIPv4, 0);
    _beacon!.broadcastEnabled = true;
    _beaconTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      final payload = utf8.encode(
        LanProtocol.beacon(
          hostName: lobby.hostName,
          port: port,
          players: lobby.players.length,
          maxPlayers: lobby.maxPlayers,
        ),
      );
      _beacon?.send(payload, InternetAddress('255.255.255.255'), LanProtocol.discoveryPort);
    });
  }

  Future<void> stop() async {
    _beaconTimer?.cancel();
    _beacon?.close();
    for (final c in _clients) {
      await c.close();
    }
    await _server?.close(force: true);
    await _lobbyCtrl.close();
  }
}

Future<String?> localHotspotAddress() async {
  final interfaces = await NetworkInterface.list(type: InternetAddressType.IPv4);
  for (final iface in interfaces) {
    for (final addr in iface.addresses) {
      if (!addr.isLoopback) return addr.address;
    }
  }
  return null;
}
