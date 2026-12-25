import 'package:material_ui/material_ui.dart';

class RushTheme {
  static const bg = Color(0xFF0B0F14);
  static const navy = Color(0xFF101826);
  static const card = Color(0xFF162033);
  static const electric = Color(0xFF3DA9FC);
  static const red = Color(0xFFFF3B4A);
  static const amber = Color(0xFFFFB020);
  static const snow = Color(0xFFE8EEF7);

  static ThemeData dark() {
    final base = ThemeData(
      brightness: Brightness.dark,
      useMaterial3: true,
      colorScheme: const ColorScheme.dark(
        primary: electric,
        secondary: amber,
        surface: navy,
        error: red,
      ),
      scaffoldBackgroundColor: bg,
    );
    return base.copyWith(
      appBarTheme: const AppBarTheme(backgroundColor: navy, foregroundColor: snow, elevation: 0),
      cardTheme: CardThemeData(
        color: card,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: Color(0x333DA9FC))),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: electric,
          foregroundColor: bg,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
    );
  }
}
