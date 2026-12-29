import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/theme.dart';
import 'app_state.dart';
import 'data/save_repository.dart';
import 'features/onboarding/onboarding.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations(const [
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  final repo = SaveRepository();
  runApp(
    ProviderScope(
      overrides: [
        saveRepoProvider.overrideWithValue(repo),
        startThemeProvider.overrideWithValue(await savedThemeMode(repo)),
      ],
      child: const StreetRushApp(),
    ),
  );
}

class StreetRushApp extends ConsumerWidget {
  const StreetRushApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp(
      title: 'STREET RUSH 3D',
      debugShowCheckedModeBanner: false,
      theme: Rush.theme(RushPalette.light),
      darkTheme: Rush.theme(),
      themeMode: ref.watch(themeModeProvider),
      themeAnimationDuration: Duration.zero,
      home: const SplashScreen(),
    );
  }
}
