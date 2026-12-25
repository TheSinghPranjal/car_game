import 'dart:convert';

class SessionMessage {
  SessionMessage({required this.type, required this.payload, this.id, this.version = 1});

  final int version;
  final String type;
  final String? id;
  final Map<String, dynamic> payload;

  Map<String, dynamic> toJson() => {'v': version, 'type': type, 'id': id, 'payload': payload};

  String encode() => jsonEncode(toJson());

  static SessionMessage? parse(dynamic raw) {
    try {
      final map = raw is String ? jsonDecode(raw) as Map<String, dynamic> : Map<String, dynamic>.from(raw as Map);
      final v = map['v'] as int? ?? 0;
      if (v != 1) return null;
      return SessionMessage(
        version: v,
        type: map['type'] as String,
        id: map['id'] as String?,
        payload: Map<String, dynamic>.from(map['payload'] as Map? ?? {}),
      );
    } catch (_) {
      return null;
    }
  }
}

class LaunchRequest {
  LaunchRequest({
    required this.sessionId,
    required this.mode,
    required this.cityId,
    required this.trackId,
    required this.carId,
    this.raceId,
    this.upgrades = const {},
    this.customization = const {},
    this.graphicsPreset = 'high',
    this.handlingPreset = 'balanced',
    this.transmission = 'auto',
    this.camera = 'chase',
    this.controls = const {'scheme': 'buttons', 'sensitivity': 1.0, 'deadZone': 0.08},
    this.masterVolume = 0.7,
    this.musicVolume = 0.35,
    this.timeOfDay = 'day',
    this.lan,
  });

  final String sessionId;
  final String mode;
  final String cityId;
  final String trackId;
  final String? raceId;
  final String carId;
  final Map<String, int> upgrades;
  final Map<String, String> customization;
  final String graphicsPreset;
  final String handlingPreset;
  final String transmission;
  final String camera;
  final Map<String, dynamic> controls;
  final double masterVolume;
  final double musicVolume;
  final String timeOfDay;
  final Map<String, dynamic>? lan;

  Map<String, dynamic> toPayload() => {
        'sessionId': sessionId,
        'mode': mode,
        'cityId': cityId,
        'trackId': trackId,
        'raceId': raceId,
        'carId': carId,
        'upgrades': upgrades,
        'customization': customization,
        'graphicsPreset': graphicsPreset,
        'handlingPreset': handlingPreset,
        'transmission': transmission,
        'camera': camera,
        'controls': controls,
        'masterVolume': masterVolume,
        'musicVolume': musicVolume,
        'timeOfDay': timeOfDay,
        'lan': lan,
      };
}
