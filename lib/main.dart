import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/theme.dart';
import 'features/screens.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations(const [
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  runApp(const ProviderScope(child: StreetRushApp()));
}

class StreetRushApp extends StatelessWidget {
  const StreetRushApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'STREET RUSH 3D',
      debugShowCheckedModeBanner: false,
      theme: RushTheme.dark(),
      home: const SplashScreen(),
    );
  }
}
