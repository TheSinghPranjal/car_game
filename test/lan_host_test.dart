import 'dart:io';

import 'package:car_race/data/lan_race/lan_client.dart';
import 'package:car_race/data/lan_race/lan_host_server_io.dart';
import 'package:car_race/data/lan_race/lan_protocol.dart';
import 'package:car_race/domain/lan_race/lan_lobby.dart';
import 'package:flutter_test/flutter_test.dart';

LanPlayer _player(String id) => LanPlayer(id: id, name: id, carId: 'city_hatch');

Future<void> _until(bool Function() done) async {
  for (var i = 0; i < 100 && !done(); i++) {
    await Future<void>.delayed(const Duration(milliseconds: 20));
  }
  expect(done(), isTrue);
}

void main() {
  test('friends join, leave, and are turned away once a race is running', () async {
    final lobby = LanLobby(hostName: 'Host')..addPlayer(_player('host'));
    final server = LanHostServer(lobby);
    await server.start();
    addTearDown(server.stop);

    final a = LanClient();
    await a.connect('127.0.0.1', LanProtocol.wsPort);
    a.join(_player('a'));
    await _until(() => lobby.players.length == 2);

    final b = LanClient();
    await b.connect('127.0.0.1', LanProtocol.wsPort);
    b.join(_player('b'));
    await _until(() => lobby.players.length == 3);
    await b.close();
    await _until(() => lobby.players.length == 2);

    await server.broadcastStart();
    final late = LanClient();
    await late.connect('127.0.0.1', LanProtocol.wsPort);
    final refused = late.endStream.first;
    late.join(_player('late'));
    expect(await refused, 'started');

    // Leaving mid-race keeps the grid as it was until the race ends.
    await a.close();
    await Future<void>.delayed(const Duration(milliseconds: 100));
    expect(lobby.players.length, 2);
    server.endRace();
    expect(lobby.players.map((p) => p.id), ['host']);
    expect(lobby.started, isFalse);
    await late.close();
  });

  test('strangers on the network cannot take the host seat or break the lobby', () async {
    final lobby = LanLobby(hostName: 'Host')..addPlayer(_player('host'));
    final server = LanHostServer(lobby);
    await server.start();
    addTearDown(server.stop);

    final fake = LanClient();
    await fake.connect('127.0.0.1', LanProtocol.wsPort);
    final refused = fake.endStream.first;
    fake.join(_player('host'));
    expect(await refused, 'full');
    await fake.close();

    final raw = await WebSocket.connect('ws://127.0.0.1:${LanProtocol.wsPort}');
    raw
      ..add('not json')
      ..add([1, 2, 3])
      ..add('{"type":"join"}')
      ..add('x' * (LanProtocol.maxMessage + 1));
    await raw.close();

    final friend = LanClient();
    await friend.connect('127.0.0.1', LanProtocol.wsPort);
    friend.join(_player('friend'));
    await _until(() => lobby.players.length == 2);
    expect(lobby.players.map((p) => p.id), ['host', 'friend']);
    await friend.close();
  });

  test('the shared address is the hotspot, not mobile data or a VPN', () {
    expect(bestLanAddress([('rmnet0', '10.20.1.4'), ('utun3', '10.8.0.2'), ('wlan0', '192.168.43.1')]), '192.168.43.1');
    expect(bestLanAddress([('en0', '192.168.1.9'), ('bridge100', '172.20.10.1')]), '172.20.10.1');
    expect(bestLanAddress([]), isNull);
  });

  test('a beacon survives odd names and bad data', () {
    final raw = LanProtocol.beacon(hostName: 'A|B', port: 1, players: 2, maxPlayers: 6);
    expect(LanProtocol.parseBeacon(raw)!['hostName'], 'A B');
    expect(LanProtocol.parseBeacon('CAR_RACE_3D_HOST|x|port|2|6'), isNull);
  });
}
