class LanProtocol {
  static const wsPort = 17890;
  static const discoveryPort = 17891;
  static const beaconPrefix = 'STREET_RUSH_HOST';

  /// Anyone on the network can connect, so nothing larger or more numerous than a real race needs is accepted.
  static const maxMessage = 16 * 1024;
  static const maxConnections = 64;

  static String beacon({required String hostName, required int port, required int players, required int maxPlayers}) {
    // The separator cannot appear inside a name.
    return '$beaconPrefix|${hostName.replaceAll('|', ' ')}|$port|$players|$maxPlayers';
  }

  static Map<String, String>? parseBeacon(String raw) {
    final parts = raw.split('|');
    if (parts.length < 5 || parts.first != beaconPrefix) return null;
    if (parts.sublist(2, 5).any((p) => int.tryParse(p) == null)) return null;
    final port = int.parse(parts[2]);
    if (port < 1 || port > 65535) return null;
    return {
      'hostName': parts[1],
      'port': parts[2],
      'players': parts[3],
      'maxPlayers': parts[4],
    };
  }
}
