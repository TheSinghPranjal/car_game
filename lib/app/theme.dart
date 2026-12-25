import 'package:material_ui/material_ui.dart';

/// Design tokens for the whole app.
abstract final class Rush {
  static const bg = Color(0xFF0A0E15);
  static const panel = Color(0xFF121A27);
  static const raised = Color(0xFF1B2638);
  static const line = Color(0xFF26344A);
  static const electric = Color(0xFF3DA9FC);
  static const red = Color(0xFFFF3B4A);
  static const amber = Color(0xFFFFB020);
  static const green = Color(0xFF3DDC97);
  static const snow = Color(0xFFE8EEF7);
  static const muted = Color(0xFF93A3BC);

  static const gap = 12.0;
  static const radius = 10.0;

  static const display = TextStyle(fontSize: 30, height: 1.05, fontWeight: FontWeight.w900, fontStyle: FontStyle.italic, color: snow);
  static const title = TextStyle(fontSize: 19, height: 1.15, fontWeight: FontWeight.w900, fontStyle: FontStyle.italic, color: snow);
  static const strong = TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: snow);
  static const body = TextStyle(fontSize: 14, height: 1.35, color: snow);
  static const small = TextStyle(fontSize: 12.5, height: 1.3, color: muted);

  static ThemeData theme() {
    final base = ThemeData(
      brightness: Brightness.dark,
      useMaterial3: true,
      colorScheme: const ColorScheme.dark(primary: electric, onPrimary: bg, secondary: amber, surface: panel, onSurface: snow, error: red),
      scaffoldBackgroundColor: bg,
    );
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius));
    return base.copyWith(
      dialogTheme: DialogThemeData(backgroundColor: panel, shape: shape, titleTextStyle: title, contentTextStyle: body),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: raised,
        contentTextStyle: body,
        behavior: SnackBarBehavior.floating,
        width: 420,
        shape: shape,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: raised,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: BorderSide.none),
      ),
      textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: snow, minimumSize: const Size(48, 48))),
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
