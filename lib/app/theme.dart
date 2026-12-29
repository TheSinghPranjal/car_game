import 'package:material_ui/material_ui.dart';

/// Colours and text styles for one brightness. Widgets read them with `context.rush`,
/// so everything on screen follows the theme the moment it changes.
@immutable
class RushPalette extends ThemeExtension<RushPalette> {
  const RushPalette._({
    required this.brightness,
    required this.bg,
    required this.panel,
    required this.raised,
    required this.line,
    required this.electric,
    required this.red,
    required this.amber,
    required this.green,
    required this.snow,
    required this.muted,
    required this.glow,
    required this.spotlight,
    required this.lockTint,
    required this.veil,
    required this.cardVeil,
    required this.medals,
  });

  final Brightness brightness;
  final Color bg;
  final Color panel;
  final Color raised;
  final Color line;
  final Color electric;
  final Color red;
  final Color amber;
  final Color green;

  /// Main ink: near white on dark, near black on light.
  final Color snow;
  final Color muted;

  /// Top of the home screen's background.
  final Color glow;

  /// The pool of light behind the player's car.
  final Color spotlight;

  /// Laid over pictures of places not open yet.
  final Color lockTint;

  /// Top and middle of the fade between a city picture and the content over it.
  final (Color, Color) veil;
  final (Color, Color) cardVeil;
  final Map<String, Color> medals;

  static const dark = RushPalette._(
    brightness: Brightness.dark,
    bg: Color(0xFF0A0E15),
    panel: Color(0xFF121A27),
    raised: Color(0xFF1B2638),
    line: Color(0xFF26344A),
    electric: Color(0xFF3DA9FC),
    red: Color(0xFFFF3B4A),
    amber: Color(0xFFFFB020),
    green: Color(0xFF3DDC97),
    snow: Color(0xFFE8EEF7),
    muted: Color(0xFF93A3BC),
    glow: Color(0xFF131D2E),
    spotlight: Color(0xFF33496B),
    lockTint: Color(0xB30A0E15),
    veil: (Color(0x990A0E15), Color(0x330A0E15)),
    cardVeil: (Color(0x660A0E15), Color(0x330A0E15)),
    medals: {'gold': Color(0xFFFFC83D), 'silver': Color(0xFFC9D3E0), 'bronze': Color(0xFFD08A54)},
  );

  /// Accents are deeper than in the dark theme so text and icons keep a 4.5:1 contrast.
  static const light = RushPalette._(
    brightness: Brightness.light,
    bg: Color(0xFFF1F5FA),
    panel: Color(0xFFFFFFFF),
    raised: Color(0xFFDFE7F2),
    line: Color(0xFFB9C6D8),
    electric: Color(0xFF0A5FB8),
    red: Color(0xFFC01F2E),
    amber: Color(0xFF7D5000),
    green: Color(0xFF0A6B42),
    snow: Color(0xFF111A28),
    muted: Color(0xFF4A586F),
    glow: Color(0xFFDCE7F5),
    spotlight: Color(0xFFC9D9EE),
    lockTint: Color(0xB3F1F5FA),
    veil: (Color(0xCCF1F5FA), Color(0x99F1F5FA)),
    cardVeil: (Color(0xD9FFFFFF), Color(0x40FFFFFF)),
    medals: {'gold': Color(0xFFA87500), 'silver': Color(0xFF66748A), 'bronze': Color(0xFF9A5426)},
  );

  TextStyle get display => TextStyle(fontSize: 30, height: 1.05, fontWeight: FontWeight.w900, fontStyle: FontStyle.italic, color: snow);
  TextStyle get title => TextStyle(fontSize: 19, height: 1.15, fontWeight: FontWeight.w900, fontStyle: FontStyle.italic, color: snow);
  TextStyle get strong => TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: snow);
  TextStyle get body => TextStyle(fontSize: 14, height: 1.35, color: snow);
  TextStyle get small => TextStyle(fontSize: 12.5, height: 1.3, color: muted);

  @override
  RushPalette copyWith() => this;

  /// Themes switch at once (see `StreetRushApp`), so there is nothing to blend.
  @override
  RushPalette lerp(RushPalette? other, double t) => other == null || t < 0.5 ? this : other;
}

extension RushTheme on BuildContext {
  RushPalette get rush => Theme.of(this).extension<RushPalette>() ?? RushPalette.dark;
}

/// Measurements and the Material theme built from a palette.
abstract final class Rush {
  static const gap = 12.0;
  static const radius = 10.0;

  static ThemeData theme([RushPalette p = RushPalette.dark]) {
    final isDark = p.brightness == Brightness.dark;
    final base = ThemeData(
      brightness: p.brightness,
      useMaterial3: true,
      colorScheme: (isDark ? const ColorScheme.dark() : const ColorScheme.light()).copyWith(
        primary: p.electric,
        onPrimary: p.bg,
        secondary: p.amber,
        surface: p.panel,
        onSurface: p.snow,
        error: p.red,
      ),
      scaffoldBackgroundColor: p.bg,
      extensions: [p],
    );
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius));
    return base.copyWith(
      dialogTheme: DialogThemeData(backgroundColor: p.panel, shape: shape, titleTextStyle: p.title, contentTextStyle: p.body),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: p.raised,
        contentTextStyle: p.body,
        behavior: SnackBarBehavior.floating,
        width: 420,
        shape: shape,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: p.raised,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: BorderSide.none),
      ),
      textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: p.snow, minimumSize: const Size(48, 48))),
    );
  }
}

/// Words shown for ids in the catalog.
const modeNames = {
  'sprint': 'Sprint',
  'circuit': 'Circuit',
  'time_trial': 'Time trial',
  'checkpoint': 'Checkpoint',
  'drift': 'Drift',
  'elimination': 'Elimination',
  'rival_duel': 'Rival duel',
  'offroad': 'Off-road',
};

const modeIcons = {
  'sprint': Icons.flag,
  'circuit': Icons.loop,
  'time_trial': Icons.timer,
  'checkpoint': Icons.pin_drop,
  'drift': Icons.waves,
  'elimination': Icons.person_remove,
  'rival_duel': Icons.sports_mma,
  'offroad': Icons.terrain,
};

const modeRules = {
  'sprint': 'Point to point. First across the finish line wins.',
  'circuit': 'Full laps against the field. First home wins.',
  'time_trial': 'You against the clock. Beat the gold time.',
  'checkpoint': 'The clock is short. Every gate adds time.',
  'drift': 'Sixty seconds of sliding. Long drifts multiply; hitting a wall drops the combo.',
  'elimination': 'Last place is removed every 20 seconds.',
  'rival_duel': 'One rival, one race.',
  'offroad': 'Loose surface. High clearance and grip pay off.',
};

const categoryNames = {
  'starter': 'Starter',
  'sport': 'Sport',
  'super': 'Super',
  'hyper': 'Hyper',
  'offroad': 'Off-road',
  'drift': 'Drift',
};

const difficultyLevels = ['beginner', 'amateur', 'pro', 'elite', 'expert'];

const timeNames = {'day': 'Morning', 'noon': 'Noon', 'evening': 'Sunset', 'night': 'Night'};

String credits(num value) {
  final digits = value.round().toString();
  final out = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) out.write(',');
    out.write(digits[i]);
  }
  return out.toString();
}

String raceTime(num? ms) {
  if (ms == null || ms <= 0) return '--';
  final s = ms / 1000;
  return '${s ~/ 60}:${(s % 60).toStringAsFixed(2).padLeft(5, '0')}';
}

Color hexColor(String hex) => Color(int.parse('FF${hex.replaceAll('#', '')}', radix: 16));
