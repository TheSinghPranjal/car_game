class LanPlayer {
  LanPlayer({required this.id, required this.name, required this.carId, this.ready = false});
  final String id;
  final String name;
  final String carId;
  bool ready;

  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'carId': carId, 'ready': ready};

  factory LanPlayer.fromJson(Map<String, dynamic> j) => LanPlayer(
        id: j['id'] as String,
        name: j['name'] as String? ?? 'Racer',
        carId: j['carId'] as String? ?? 'city_hatch',
        ready: j['ready'] == true,
      );
}

class LanLobby {
  LanLobby({
    required this.hostName,
    this.maxPlayers = 6,
    this.cityId = 'neon_bay',
    this.trackId = 'nb_harbor_loop',
    this.timeOfDay = 'evening',
  }) : players = [];

  final String hostName;
  int maxPlayers;
  String cityId;
  String trackId;
  String timeOfDay;
  final List<LanPlayer> players;
  bool started = false;

  static int clampMaxPlayers(int value) => value.clamp(6, 10);

  bool get isFull => players.length >= maxPlayers;

  bool addPlayer(LanPlayer player) {
    if (started || isFull) return false;
    if (players.any((p) => p.id == player.id)) return true;
    players.add(player);
    return true;
  }

  void removePlayer(String id) {
    players.removeWhere((p) => p.id == id);
  }

  Map<String, dynamic> toJson() => {
        'hostName': hostName,
        'maxPlayers': maxPlayers,
        'cityId': cityId,
        'trackId': trackId,
        'timeOfDay': timeOfDay,
        'started': started,
        'players': players.map((p) => p.toJson()).toList(),
      };

  factory LanLobby.fromJson(Map<String, dynamic> j) {
    final lobby = LanLobby(
      hostName: j['hostName'] as String? ?? 'Host',
      maxPlayers: clampMaxPlayers((j['maxPlayers'] as num?)?.toInt() ?? 6),
      cityId: j['cityId'] as String? ?? 'neon_bay',
      trackId: j['trackId'] as String? ?? 'nb_harbor_loop',
      timeOfDay: j['timeOfDay'] as String? ?? 'evening',
    );
    lobby.started = j['started'] == true;
    for (final raw in (j['players'] as List? ?? [])) {
      lobby.players.add(LanPlayer.fromJson(Map<String, dynamic>.from(raw as Map)));
    }
    return lobby;
  }
}
