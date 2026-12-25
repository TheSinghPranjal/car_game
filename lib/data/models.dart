class RankDef {
  RankDef({required this.id, required this.name, required this.reputation});
  final String id;
  final String name;
  final int reputation;
  factory RankDef.fromJson(Map<String, dynamic> j) =>
      RankDef(id: j['id'] as String, name: j['name'] as String, reputation: j['reputation'] as int);
}

class CarStats {
  CarStats({
    required this.powerHp,
    required this.torqueNm,
    required this.massKg,
    required this.dragCd,
    required this.downforce,
    required this.grip,
    required this.brakePower,
    required this.steerSpeed,
    required this.wheelbase,
    required this.weightFront,
    required this.gearRatios,
    required this.finalDrive,
    required this.nitroCapacity,
    required this.offroad,
    required this.driftBias,
  });

  final double powerHp;
  final double torqueNm;
  final double massKg;
  final double dragCd;
  final double downforce;
  final double grip;
  final double brakePower;
  final double steerSpeed;
  final double wheelbase;
  final double weightFront;
  final List<double> gearRatios;
  final double finalDrive;
  final double nitroCapacity;
  final double offroad;
  final double driftBias;

  factory CarStats.fromJson(Map<String, dynamic> j) => CarStats(
        powerHp: (j['powerHp'] as num).toDouble(),
        torqueNm: (j['torqueNm'] as num).toDouble(),
        massKg: (j['massKg'] as num).toDouble(),
        dragCd: (j['dragCd'] as num).toDouble(),
        downforce: (j['downforce'] as num).toDouble(),
        grip: (j['grip'] as num).toDouble(),
        brakePower: (j['brakePower'] as num).toDouble(),
        steerSpeed: (j['steerSpeed'] as num).toDouble(),
        wheelbase: (j['wheelbase'] as num).toDouble(),
        weightFront: (j['weightFront'] as num).toDouble(),
        gearRatios: (j['gearRatios'] as List).map((e) => (e as num).toDouble()).toList(),
        finalDrive: (j['finalDrive'] as num).toDouble(),
        nitroCapacity: (j['nitroCapacity'] as num).toDouble(),
        offroad: (j['offroad'] as num).toDouble(),
        driftBias: (j['driftBias'] as num).toDouble(),
      );

  Map<String, dynamic> toJson() => {
        'powerHp': powerHp,
        'torqueNm': torqueNm,
        'massKg': massKg,
        'dragCd': dragCd,
        'downforce': downforce,
        'grip': grip,
        'brakePower': brakePower,
        'steerSpeed': steerSpeed,
        'wheelbase': wheelbase,
        'weightFront': weightFront,
        'gearRatios': gearRatios,
        'finalDrive': finalDrive,
        'nitroCapacity': nitroCapacity,
        'offroad': offroad,
        'driftBias': driftBias,
      };

  CarStats copyWith({
    double? powerHp,
    double? torqueNm,
    double? massKg,
    double? dragCd,
    double? downforce,
    double? grip,
    double? brakePower,
    double? nitroCapacity,
    double? offroad,
    double? driftBias,
    double? finalDrive,
  }) {
    return CarStats(
      powerHp: powerHp ?? this.powerHp,
      torqueNm: torqueNm ?? this.torqueNm,
      massKg: massKg ?? this.massKg,
      dragCd: dragCd ?? this.dragCd,
      downforce: downforce ?? this.downforce,
      grip: grip ?? this.grip,
      brakePower: brakePower ?? this.brakePower,
      steerSpeed: steerSpeed,
      wheelbase: wheelbase,
      weightFront: weightFront,
      gearRatios: gearRatios,
      finalDrive: finalDrive ?? this.finalDrive,
      nitroCapacity: nitroCapacity ?? this.nitroCapacity,
      offroad: offroad ?? this.offroad,
      driftBias: driftBias ?? this.driftBias,
    );
  }
}

class CarDef {
  CarDef({
    required this.id,
    required this.name,
    required this.category,
    required this.price,
    required this.requiredRank,
    required this.unlock,
    required this.stats,
    required this.paints,
    required this.blurb,
  });
  final String id;
  final String name;
  final String category;
  final int price;
  final String requiredRank;
  final String unlock;
  final CarStats stats;
  final List<String> paints;
  final String blurb;
  factory CarDef.fromJson(Map<String, dynamic> j) => CarDef(
        id: j['id'] as String,
        name: j['name'] as String,
        category: j['category'] as String,
        price: j['price'] as int,
        requiredRank: j['requiredRank'] as String,
        unlock: j['unlock'] as String,
        stats: CarStats.fromJson(j['stats'] as Map<String, dynamic>),
        paints: (j['paints'] as List).cast<String>(),
        blurb: j['blurb'] as String,
      );
}

class CityDef {
  CityDef({
    required this.id,
    required this.name,
    required this.tagline,
    required this.unlockRank,
    required this.theme,
  });
  final String id;
  final String name;
  final String tagline;
  final String unlockRank;
  final String theme;
  factory CityDef.fromJson(Map<String, dynamic> j) => CityDef(
        id: j['id'] as String,
        name: j['name'] as String,
        tagline: j['tagline'] as String,
        unlockRank: j['unlockRank'] as String,
        theme: j['theme'] as String,
      );
}

class TrackDef {
  TrackDef({required this.id, required this.cityId, required this.name, required this.kind, this.points = const [], this.closed = false});
  final String id;
  final String cityId;
  final String name;
  final String kind;
  /// Route corners as (x, z) metres.
  final List<(double, double)> points;
  final bool closed;
  factory TrackDef.fromJson(Map<String, dynamic> j) => TrackDef(
        id: j['id'] as String,
        cityId: j['cityId'] as String,
        name: j['name'] as String,
        kind: j['kind'] as String,
        closed: (j['spline'] as Map?)?['closed'] == true,
        points: [
          for (final p in ((j['spline'] as Map?)?['points'] as List? ?? const []))
            (((p as List)[0] as num).toDouble(), (p[2] as num).toDouble()),
        ],
      );
}

class RaceDef {
  RaceDef({
    required this.id,
    required this.name,
    required this.cityId,
    required this.trackId,
    required this.mode,
    required this.requiredRank,
    required this.laps,
    required this.opponents,
    required this.difficulty,
    required this.purse,
    required this.reputation,
    this.rivalId,
    this.unlockCarId,
    this.timeLimitSec = 0,
  });
  final String id;
  final String name;
  final String cityId;
  final String trackId;
  final String mode;
  final String requiredRank;
  final int laps;
  final int opponents;
  final String difficulty;
  final int purse;
  final int reputation;
  final String? rivalId;
  final String? unlockCarId;
  final int timeLimitSec;
  factory RaceDef.fromJson(Map<String, dynamic> j) => RaceDef(
        id: j['id'] as String,
        name: j['name'] as String,
        cityId: j['cityId'] as String,
        trackId: j['trackId'] as String,
        mode: j['mode'] as String,
        requiredRank: j['requiredRank'] as String,
        laps: j['laps'] as int,
        opponents: j['opponents'] as int,
        difficulty: j['difficulty'] as String,
        purse: j['purse'] as int,
        reputation: j['reputation'] as int,
        rivalId: j['rivalId'] as String?,
        unlockCarId: j['unlockCarId'] as String?,
        timeLimitSec: (j['timeLimitSec'] as num?)?.toInt() ?? 0,
      );
}

class RivalDef {
  RivalDef({
    required this.id,
    required this.name,
    required this.cityId,
    required this.carId,
    required this.personality,
    required this.difficulty,
    required this.bark,
  });
  final String id;
  final String name;
  final String cityId;
  final String carId;
  final String personality;
  final String difficulty;
  final String bark;
  factory RivalDef.fromJson(Map<String, dynamic> j) => RivalDef(
        id: j['id'] as String,
        name: j['name'] as String,
        cityId: j['cityId'] as String,
        carId: j['carId'] as String,
        personality: j['personality'] as String,
        difficulty: j['difficulty'] as String,
        bark: j['bark'] as String,
      );
}

class ChampionshipDef {
  ChampionshipDef({
    required this.id,
    required this.name,
    required this.cityId,
    required this.requiredRank,
    required this.raceIds,
    required this.rewardCredits,
    required this.rewardRep,
  });
  final String id;
  final String name;
  final String cityId;
  final String requiredRank;
  final List<String> raceIds;
  final int rewardCredits;
  final int rewardRep;
  factory ChampionshipDef.fromJson(Map<String, dynamic> j) => ChampionshipDef(
        id: j['id'] as String,
        name: j['name'] as String,
        cityId: j['cityId'] as String,
        requiredRank: j['requiredRank'] as String,
        raceIds: (j['raceIds'] as List).cast<String>(),
        rewardCredits: j['rewardCredits'] as int,
        rewardRep: j['rewardRep'] as int,
      );
}

class UpgradeCategory {
  UpgradeCategory({
    required this.id,
    required this.name,
    required this.maxLevel,
    required this.baseCost,
    required this.costStep,
    required this.effects,
  });
  final String id;
  final String name;
  final int maxLevel;
  final int baseCost;
  final int costStep;
  final Map<String, double> effects;
  factory UpgradeCategory.fromJson(Map<String, dynamic> j) => UpgradeCategory(
        id: j['id'] as String,
        name: j['name'] as String,
        maxLevel: j['maxLevel'] as int,
        baseCost: j['baseCost'] as int,
        costStep: j['costStep'] as int,
        effects: (j['effects'] as Map<String, dynamic>).map((k, v) => MapEntry(k, (v as num).toDouble())),
      );
  int costForLevel(int nextLevel) => baseCost + costStep * (nextLevel - 1);
}

class MissionDef {
  MissionDef({
    required this.id,
    required this.name,
    required this.desc,
    required this.type,
    required this.target,
    required this.credits,
    required this.rep,
    this.cityId,
  });
  final String id;
  final String name;
  final String desc;
  final String type;
  final num target;
  final int credits;
  final int rep;
  final String? cityId;
  factory MissionDef.fromJson(Map<String, dynamic> j) => MissionDef(
        id: j['id'] as String,
        name: j['name'] as String,
        desc: j['desc'] as String,
        type: j['type'] as String,
        target: j['target'] as num,
        credits: j['credits'] as int,
        rep: j['rep'] as int,
        cityId: j['cityId'] as String?,
      );
}

class AchievementDef {
  AchievementDef({required this.id, required this.name, required this.desc, required this.credits});
  final String id;
  final String name;
  final String desc;
  final int credits;
  factory AchievementDef.fromJson(Map<String, dynamic> j) => AchievementDef(
        id: j['id'] as String,
        name: j['name'] as String,
        desc: j['desc'] as String,
        credits: j['credits'] as int,
      );
}
