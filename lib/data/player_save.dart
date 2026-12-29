class PlayerSave {
  PlayerSave({
    required this.version,
    required this.profileName,
    required this.credits,
    required this.reputation,
    required this.rankId,
    required this.ownedCarIds,
    required this.activeCarId,
    required this.upgrades,
    required this.customization,
    required this.unlockedCityIds,
    required this.raceRecords,
    required this.championships,
    required this.missions,
    required this.achievements,
    required this.claimedResultIds,
    required this.settings,
    required this.collectibles,
    required this.wins,
    required this.freeDriveMeters,
    this.racesFinished = 0,
    List<String>? ownedParts,
    this.recovered = false,
  }) : ownedParts = ownedParts ?? [];

  int version;
  String profileName;
  int credits;
  int reputation;
  String rankId;
  List<String> ownedCarIds;
  String activeCarId;
  Map<String, Map<String, int>> upgrades;
  Map<String, Map<String, String>> customization;
  List<String> unlockedCityIds;
  Map<String, Map<String, dynamic>> raceRecords;
  Map<String, dynamic> championships;
  Map<String, dynamic> missions;
  List<String> achievements;
  List<String> claimedResultIds;
  Map<String, dynamic> settings;
  List<String> collectibles;
  int wins;
  int racesFinished;
  double freeDriveMeters;

  /// Bought customization parts, as `carId:kind:partId`.
  List<String> ownedParts;
  bool recovered;

  factory PlayerSave.fresh() => PlayerSave(
        version: 1,
        profileName: '',
        credits: 2500,
        reputation: 0,
        rankId: 'rookie',
        ownedCarIds: ['city_hatch'],
        activeCarId: 'city_hatch',
        upgrades: {},
        customization: {},
        unlockedCityIds: ['neon_bay'],
        raceRecords: {},
        championships: {},
        missions: {},
        achievements: [],
        claimedResultIds: [],
        settings: {
          'themeMode': 'system',
          'masterVolume': 0.7,
          'musicVolume': 0.35,
          'graphicsPreset': 'high',
          'handlingPreset': 'balanced',
          'controlScheme': 'buttons',
          'controlLayout': 'standard',
          'controlSize': 'normal',
          'controlHeight': 'normal',
          'sensitivity': 1.0,
          'deadZone': 0.08,
          'camera': 'chase',
          'transmission': 'auto',
          'timeOfDay': 'day',
          'dayNightCycle': true,
          'motionBlur': true,
          'maxLanPlayers': 6,
          'units': 'kmh',
          'hudScale': 1.0,
          'cameraDistance': 1.0,
        },
        collectibles: [],
        wins: 0,
        freeDriveMeters: 0,
      );

  factory PlayerSave.fromJson(Map<String, dynamic> j) {
    final save = PlayerSave._parse(j);
    // Parts fitted before parts had to be bought stay with their owner.
    save.customization.forEach((car, look) {
      for (final kind in partKinds) {
        final id = look[kind];
        if (id != null && !save.ownsPart(car, kind, id)) save.ownedParts.add('$car:$kind:$id');
      }
    });
    return save;
  }

  static const partKinds = ['wheels', 'spoiler', 'kit'];

  bool ownsPart(String car, String kind, String id) => ownedParts.contains('$car:$kind:$id');

  factory PlayerSave._parse(Map<String, dynamic> j) => PlayerSave(
        version: j['version'] as int? ?? 1,
        profileName: j['profileName'] as String? ?? '',
        credits: j['credits'] as int? ?? 2500,
        reputation: j['reputation'] as int? ?? 0,
        rankId: j['rankId'] as String? ?? 'rookie',
        ownedCarIds: (j['ownedCarIds'] as List?)?.cast<String>() ?? ['city_hatch'],
        activeCarId: j['activeCarId'] as String? ?? 'city_hatch',
        upgrades: ((j['upgrades'] as Map?) ?? {}).map(
          (k, v) => MapEntry(k as String, (v as Map).map((ik, iv) => MapEntry(ik as String, iv as int))),
        ),
        customization: ((j['customization'] as Map?) ?? {}).map(
          (k, v) => MapEntry(k as String, (v as Map).map((ik, iv) => MapEntry(ik as String, '$iv'))),
        ),
        unlockedCityIds: (j['unlockedCityIds'] as List?)?.cast<String>() ?? ['neon_bay'],
        raceRecords: ((j['raceRecords'] as Map?) ?? {}).map(
          (k, v) => MapEntry(k as String, Map<String, dynamic>.from(v as Map)),
        ),
        championships: Map<String, dynamic>.from(j['championships'] as Map? ?? {}),
        missions: Map<String, dynamic>.from(j['missions'] as Map? ?? {}),
        achievements: (j['achievements'] as List?)?.cast<String>() ?? [],
        claimedResultIds: (j['claimedResultIds'] as List?)?.cast<String>() ?? [],
        settings: {...PlayerSave.fresh().settings, ...Map<String, dynamic>.from(j['settings'] as Map? ?? {})},
        collectibles: (j['collectibles'] as List?)?.cast<String>() ?? [],
        wins: j['wins'] as int? ?? 0,
        racesFinished: j['racesFinished'] as int? ?? (j['raceRecords'] as Map? ?? {}).length,
        freeDriveMeters: (j['freeDriveMeters'] as num?)?.toDouble() ?? 0,
        ownedParts: (j['ownedParts'] as List?)?.cast<String>().toList(),
      );

  Map<String, dynamic> toJson() => {
        'version': version,
        'profileName': profileName,
        'credits': credits,
        'reputation': reputation,
        'rankId': rankId,
        'ownedCarIds': ownedCarIds,
        'activeCarId': activeCarId,
        'upgrades': upgrades,
        'customization': customization,
        'unlockedCityIds': unlockedCityIds,
        'raceRecords': raceRecords,
        'championships': championships,
        'missions': missions,
        'achievements': achievements,
        'claimedResultIds': claimedResultIds,
        'settings': settings,
        'collectibles': collectibles,
        'wins': wins,
        'racesFinished': racesFinished,
        'freeDriveMeters': freeDriveMeters,
        'ownedParts': ownedParts,
      };

  Map<String, int> upgradesFor(String carId) => upgrades[carId] ?? {};
  Map<String, String> lookFor(String carId) =>
      customization[carId] ?? {'paint': '', 'wheels': 'stock', 'spoiler': 'none', 'kit': 'stock', 'neon': '#000000', 'plate': 'RUSH'};
}
