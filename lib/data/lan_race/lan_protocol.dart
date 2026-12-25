class LanProtocol {
  static const wsPort = 17890;
  static const discoveryPort = 17891;
  static const beaconPrefix = 'STREET_RUSH_HOST';

  static String beacon({required String hostName, required int port, required int players, required int maxPlayers}) {
    return '$beaconPrefix|$hostName|$port|$players|$maxPlayers';
  }

  static Map<String, String>? parseBeacon(String raw) {
    final parts = raw.split('|');
    if (parts.length < 5 || parts.first != beaconPrefix) return null;
    return {
      'hostName': parts[1],
      'port': parts[2],
      'players': parts[3],
      'maxPlayers': parts[4],
    };
  }
}
