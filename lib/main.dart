import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/theme.dart';
import 'features/onboarding/onboarding.dart';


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
      theme: Rush.theme(),
      home: const SplashScreen(),
    );
  }
}
