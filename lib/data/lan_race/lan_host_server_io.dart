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

  /// Lobby connections by player. Races open their own sockets, which are not listed here.
  final _members = <WebSocket, String>{};
  final _left = <String>{};
  final _lobbyCtrl = StreamController<LanLobby>.broadcast();

  Stream<LanLobby> get lobbyStream => _lobbyCtrl.stream;
  String? hostAddress;
  int get port => LanProtocol.wsPort;

  Future<void> start() async {
    hostAddress = await localHotspotAddress();
    _server = await HttpServer.bind(InternetAddress.anyIPv4, LanProtocol.wsPort);
    _server!.listen((request) async {
      if (WebSocketTransformer.isUpgradeRequest(request)) {
        if (_clients.length >= LanProtocol.maxConnections) {
          request.response.statusCode = HttpStatus.serviceUnavailable;
          await request.response.close();
          return;
        }
        final WebSocket socket;
        try {
          socket = await WebSocketTransformer.upgrade(request);
        } catch (_) {
          // Not a real WebSocket client; the transformer has already answered it.
          return;
        }
        _clients.add(socket);
        socket.listen(
          (raw) => _onMessage(socket, raw),
          onDone: () => _drop(socket),
          onError: (_) => _drop(socket),
        );
        _send(socket, {'type': 'lobby', 'lobby': lobby.toJson()});
      } else {
        request.response.statusCode = 200;
        request.response.write('Car Race 3D LAN');
        await request.response.close();
      }
    });
    await _startBeacon();
    _lobbyCtrl.add(lobby);
  }

  void _drop(WebSocket socket) {
    _clients.remove(socket);
    final id = _members.remove(socket);
    if (id == null) return;
    if (lobby.started) {
      // The grid is fixed until the race ends.
      _left.add(id);
    } else {
      lobby.removePlayer(id);
      updateLobby();
    }
  }

  void _onMessage(WebSocket socket, dynamic raw) {
    if (raw is! String || raw.length > LanProtocol.maxMessage) return;
    try {
      final msg = jsonDecode(raw) as Map<String, dynamic>;
      switch (msg['type']) {
        case 'join':
          final player = LanPlayer.fromJson(Map<String, dynamic>.from(msg['player'] as Map));
          // Nobody may take the seat of someone else, or the host would leave the grid when they hang up.
          final taken = lobby.players.any((p) => p.id == player.id) && _members[socket] != player.id;
          if (taken || !lobby.addPlayer(player)) {
            _send(socket, {'type': 'rejected', 'reason': lobby.started ? 'started' : 'full'});
            return;
          }
          _members[socket] = player.id;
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

  /// Back to the lobby after a race, so another can start and new friends can join.
  void endRace() {
    lobby.started = false;
    _left
      ..forEach(lobby.removePlayer)
      ..clear();
    updateLobby();
  }

  void updateLobby() {
    if (_lobbyCtrl.isClosed) return;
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
      try {
        _beacon?.send(payload, InternetAddress('255.255.255.255'), LanProtocol.discoveryPort);
      } on SocketException {
        // No network for a moment; the next beacon tries again.
      }
    });
  }

  Future<void> stop() async {
    _beaconTimer?.cancel();
    _beacon?.close();
    for (final c in _clients.toList()) {
      await c.close();
    }
    await _server?.close(force: true);
    await _lobbyCtrl.close();
  }
}

Future<String?> localHotspotAddress() async {
  final found = <(String, String)>[];
  for (final iface in await NetworkInterface.list(type: InternetAddressType.IPv4)) {
    for (final addr in iface.addresses) {
      if (!addr.isLoopback) found.add((iface.name, addr.address));
    }
  }
  return bestLanAddress(found);
}

/// Picks the address friends can reach: hotspot and Wi-Fi first, never mobile data or VPN if avoidable.
String? bestLanAddress(List<(String, String)> interfaces) {
  int score((String, String) entry) {
    final (name, address) = entry;
    if (RegExp(r'^(rmnet|ccmni|pdp_ip|utun|tun|ppp|ipsec)').hasMatch(name)) return 0;
    final hotspot = RegExp(r'^(bridge|ap|swlan|softap)').hasMatch(name) ? 4 : 0;
    final wifi = RegExp(r'^(wlan|en)').hasMatch(name) ? 2 : 0;
    final private = RegExp(r'^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)').hasMatch(address) ? 2 : 0;
    return 1 + hotspot + wifi + private;
  }

  if (interfaces.isEmpty) return null;
  return interfaces.reduce((a, b) => score(b) > score(a) ? b : a).$2;
}
