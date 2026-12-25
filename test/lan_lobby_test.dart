import 'package:car_race/domain/lan_race/lan_lobby.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('default lobby holds 6 racers and rejects a 7th', () {
    final lobby = LanLobby(hostName: 'Host');
    expect(lobby.maxPlayers, 6);
    for (var i = 0; i < 6; i++) {
      expect(lobby.addPlayer(LanPlayer(id: 'p$i', name: 'R$i', carId: 'city_hatch')), isTrue);
    }
    expect(lobby.addPlayer(LanPlayer(id: 'p6', name: 'Late', carId: 'city_hatch')), isFalse);
  });

  test('settings can raise the cap to 10 but not beyond', () {
    expect(LanLobby.clampMaxPlayers(4), 6);
    expect(LanLobby.clampMaxPlayers(8), 8);
    expect(LanLobby.clampMaxPlayers(12), 10);
  });
}
