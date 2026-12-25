import 'dart:async';

import '../../domain/lan_race/lan_lobby.dart';

class LanHostServer {
  LanHostServer(this.lobby);
  final LanLobby lobby;
  final _lobbyCtrl = StreamController<LanLobby>.broadcast();
  Stream<LanLobby> get lobbyStream => _lobbyCtrl.stream;
  String? hostAddress;
  int get port => 17890;

  Future<void> start() async {
    throw UnsupportedError('Hosting a friends race needs the Android or iOS app on a shared hotspot.');
  }

  void updateLobby() => _lobbyCtrl.add(lobby);

  Future<void> broadcastStart() async {}

  void endRace() {}

  Future<void> stop() async {
    await _lobbyCtrl.close();
  }
}

Future<String?> localHotspotAddress() async => null;
