import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../home/home_screen.dart';

class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  bool _shown = false;

  @override
  void initState() {
    super.initState();
    Future<void>.delayed(const Duration(milliseconds: 1200), () {
      if (!mounted) return;
      setState(() => _shown = true);
      _go(ref.read(gameProvider));
    });
  }

  void _go(GameState game) {
    if (!_shown || !mounted || game.loading || game.save == null) return;
    replaceWith<void>(context, game.save!.profileName.isEmpty ? const ProfileScreen() : const HomeScreen());
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(gameProvider, (_, game) => _go(game));
    final error = ref.watch(gameProvider).error;
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          const CityBackdrop('neon_bay', strength: 0.75),
          Center(
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text('STREET RUSH 3D', style: context.rush.display.copyWith(fontSize: 52)),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Image.asset('assets/branding/lazy_bear_club.png', width: 34, height: 34, errorBuilder: (_, _, _) => const SizedBox.shrink()),
                      const SizedBox(width: 10),
                      Text('by "The Lazy Bear Club"', style: context.rush.body),
                    ],
                  ),
                  const SizedBox(height: 26),
                  if (error == null)
                    const SizedBox(width: 180, child: LinearProgressIndicator(minHeight: 3))
                  else ...[
                    Text('The game data could not be loaded.', style: context.rush.body),
                    Text(error, style: context.rush.small, maxLines: 2, overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 12),
                    RushButton('Try again', onPressed: () => ref.read(gameProvider.notifier).retryBoot()),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// New career: a name and a colour for the first car.
class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  final _name = TextEditingController();
  String? _paint;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    if (_busy) return;
    setState(() => _busy = true);
    final game = ref.read(gameProvider.notifier);
    if (_paint != null) await game.setCustomization(ref.read(gameProvider).save!.activeCarId, 'paint', _paint!);
    await game.createProfile(_name.text);
    if (mounted) replaceWith<void>(context, const TutorialScreen());
  }

  @override
  Widget build(BuildContext context) {
    final game = ref.watch(gameProvider);
    final save = game.save;
    final catalog = game.catalog;
    if (save == null || catalog == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final car = catalog.car(save.activeCarId);
    final paint = _paint ?? catalog.defaultPaint(car);
    return RushPage(
      title: 'New career',
      showWallet: false,
      backdrop: const CityBackdrop('neon_bay', strength: 0.35),
      child: Row(
        children: [
          Expanded(
            child: Column(
              children: [
                Expanded(child: Center(child: CarArt(car.id, paint: paint))),
                Text(car.name, style: context.rush.title),
                Text('Your first car. Light, friendly, ready to upgrade.', style: context.rush.small, textAlign: TextAlign.center),
                const SizedBox(height: 16),
              ],
            ),
          ),
          const SizedBox(width: 20),
          Expanded(
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    controller: _name,
                    maxLength: 20,
                    textInputAction: TextInputAction.done,
                    onSubmitted: (_) => _start(),
                    decoration: const InputDecoration(labelText: 'Driver name', hintText: 'Rookie'),
                  ),
                  const SizedBox(height: 4),
                  Text('Car colour', style: context.rush.strong),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      for (final p in car.paints)
                        Padding(
                          padding: const EdgeInsets.only(right: 10),
                          child: Semantics(
                            label: 'Colour $p',
                            selected: p == paint,
                            button: true,
                            child: GestureDetector(
                              onTap: () => setState(() => _paint = p),
                              child: Container(
                                width: 48,
                                height: 48,
                                decoration: BoxDecoration(shape: BoxShape.circle, color: hexColor(p), border: Border.all(width: 3, color: p == paint ? context.rush.electric : context.rush.line)),
                                child: p == paint ? Icon(Icons.check, size: 20, color: context.rush.brightness == Brightness.dark ? null : (ThemeData.estimateBrightnessForColor(hexColor(p)) == Brightness.dark ? Colors.white : Colors.black)) : null,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  RushButton('Start career', large: true, onPressed: _busy ? null : _start),
                  const SizedBox(height: 16),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// What the buttons do and how the career works. Shown once, then available from settings.
class TutorialScreen extends ConsumerWidget {
  const TutorialScreen({super.key, this.replay = false});
  final bool replay;

  static const _cards = [
    (Icons.sports_esports, 'Drive', 'Slide the pad on the left to steer. GO and BRAKE are on the right. Hold BRAKE when stopped to reverse.'),
    (Icons.local_fire_department, 'Nitro and drift', 'Hold NITRO for a boost; it refills by itself. Tap DRIFT in a bend, then keep steering with GO held to stay sideways.'),
    (Icons.trending_up, 'Climb', 'Every race pays credits and reputation. Reputation raises your rank, which opens cities, cars and upgrades.'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return RushPage(
      title: 'How to play',
      showWallet: false,
      child: Column(
        children: [
          Expanded(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, (icon, title, text)) in _cards.indexed) ...[
                  if (i > 0) const SizedBox(width: 12),
                  Expanded(
                    child: Panel(
                      padding: const EdgeInsets.all(18),
                      child: SingleChildScrollView(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(icon, size: 38, color: context.rush.electric),
                            const SizedBox(height: 12),
                            Text(title, style: context.rush.title),
                            const SizedBox(height: 6),
                            Text(text, style: context.rush.body),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),
          RushButton(
            replay ? 'Done' : 'Got it',
            large: true,
            onPressed: () {
              if (replay) {
                Navigator.pop(context);
              } else {
                replaceWith<void>(context, const HomeScreen());
              }
            },
          ),
          const SizedBox(height: 14),
        ],
      ),
    );
  }
}
