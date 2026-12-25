class DiscoveredHost {
  DiscoveredHost({required this.hostName, required this.address, required this.port, required this.players, required this.maxPlayers});
  final String hostName;
  final String address;
  final int port;
  final int players;
  final int maxPlayers;
}

class LanDiscovery {
  Stream<DiscoveredHost> get hosts => const Stream.empty();
  Future<bool> start() async => false;
  Future<void> stop() async {}
}
