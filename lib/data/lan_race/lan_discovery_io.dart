import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'lan_protocol.dart';

class DiscoveredHost {
  DiscoveredHost({required this.hostName, required this.address, required this.port, required this.players, required this.maxPlayers});
  final String hostName;
  final String address;
  final int port;
  final int players;
  final int maxPlayers;
}

class LanDiscovery {
  RawDatagramSocket? _socket;
  final _ctrl = StreamController<DiscoveredHost>.broadcast();
  Stream<DiscoveredHost> get hosts => _ctrl.stream;

  Future<void> start() async {
    _socket = await RawDatagramSocket.bind(InternetAddress.anyIPv4, LanProtocol.discoveryPort);
    _socket!.listen((event) {
      if (event != RawSocketEvent.read) return;
      final dg = _socket!.receive();
      if (dg == null) return;
      final parsed = LanProtocol.parseBeacon(utf8.decode(dg.data));
      if (parsed == null) return;
      _ctrl.add(
        DiscoveredHost(
          hostName: parsed['hostName']!,
          address: dg.address.address,
          port: int.parse(parsed['port']!),
          players: int.parse(parsed['players']!),
          maxPlayers: int.parse(parsed['maxPlayers']!),
        ),
      );
    });
  }

  Future<void> stop() async {
    _socket?.close();
    await _ctrl.close();
  }
}
