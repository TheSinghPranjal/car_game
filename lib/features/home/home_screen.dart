import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../domain/career_service.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../career/career_screen.dart';
import '../garage/garage_screen.dart';
import '../garage/shop_screen.dart';
import '../lan_race/lan_screens.dart';
import '../settings/settings_screen.dart';
import '../world/event_screen.dart';
import '../world/world_screen.dart';

/// The hub: who you are, what you drive, what to race next, and where else to go.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    if (game.save == null || game.catalog == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));

    return Scaffold(
      body: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [context.rush.glow, context.rush.bg]),
        ),
        child: SafeArea(
          minimum: const EdgeInsets.fromLTRB(16, 10, 16, 12),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1280, maxHeight: 760),
              child: Column(
                children: [
                  Row(
                    children: [
                      const Expanded(child: _RankCard()),
                      const Wallet(labelled: true),
                      const SizedBox(width: 6),
                      IconButton(tooltip: 'Settings', icon: const Icon(Icons.settings), onPressed: () => open(context, const SettingsScreen())),
                    ],
                  ),
                  const SizedBox(height: 8),
                  const Expanded(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(child: _CarCard()),
                        SizedBox(width: 10),
                        Expanded(child: _RaceCard()),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      _Tab('World', 'Pick a city', Icons.public, () => open(context, const WorldScreen())),
                      _Tab('Career', 'Your goals', Icons.emoji_events, () => open(context, const CareerScreen())),
                      _Tab('Garage', 'Tune it up', Icons.garage, () => open(context, const GarageScreen())),
                      _Tab('Shop', 'Buy cars', Icons.storefront, () => open(context, const ShopScreen())),
                      _Tab('Friends', 'Same Wi-Fi', Icons.wifi_tethering, () => open(context, const LanHubScreen()), last: true),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The car you will race in. Opens the garage.
class _CarCard extends ConsumerWidget {
  const _CarCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final car = catalog.car(save.activeCarId);
    final performance = performanceFor(catalog, save, car);
    return Semantics(
      button: true,
      label: 'Your car, ${car.name}. Open garage',
      child: Panel(
        padding: EdgeInsets.zero,
        onTap: () => open(context, const GarageScreen()),
        child: DecoratedBox(
          // A pool of light for the car to stand in.
          decoration: BoxDecoration(
            gradient: RadialGradient(center: const Alignment(0, 0.25), radius: 0.85, colors: [context.rush.spotlight, context.rush.panel]),
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Your car', style: context.rush.small),
                Text(car.name, style: context.rush.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                Expanded(child: Center(child: CarArt(car.id))),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        '${performance.topKmh.round()} km/h top speed',
                        style: context.rush.small.copyWith(color: context.rush.snow),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text('Open garage', style: context.rush.small.copyWith(color: context.rush.electric, fontWeight: FontWeight.w700)),
                    Icon(Icons.chevron_right, size: 18, color: context.rush.electric),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The next event worth driving: where it is, how it works and what it pays.
class _RaceCard extends ConsumerWidget {
  const _RaceCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final race = CareerService(catalog).nextRace(save);
    final won = save.raceRecords[race.id]?['bestPosition'] == 1;
    final heading = save.racesFinished == 0 ? 'Your first race' : (won ? 'Race again' : 'Next race');
    void go() => open(context, EventScreen(raceId: race.id));
    return Panel(
      padding: EdgeInsets.zero,
      onTap: go,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: Stack(
              fit: StackFit.expand,
              children: [
                CityArt(race.cityId),
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [context.rush.cardVeil.$1, context.rush.cardVeil.$2, context.rush.panel], stops: const [0, 0.3, 1]),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(heading, style: context.rush.small.copyWith(color: context.rush.snow)),
                      const Spacer(),
                      Text(race.name, style: context.rush.title.copyWith(fontSize: 24), maxLines: 1, overflow: TextOverflow.ellipsis),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Icon(modeIcons[race.mode], size: 17, color: context.rush.electric),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text('${modeNames[race.mode]} in ${catalog.city(race.cityId).name}', style: context.rush.strong, maxLines: 1, overflow: TextOverflow.ellipsis),
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(modeRules[race.mode] ?? '', style: context.rush.small, maxLines: 2, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 5),
                Text.rich(
                  TextSpan(
                    text: 'Win ',
                    children: [
                      TextSpan(text: '${credits(race.purse)} credits', style: TextStyle(color: context.rush.amber, fontWeight: FontWeight.w700)),
                      const TextSpan(text: ' and '),
                      TextSpan(text: '${race.reputation} reputation', style: TextStyle(color: context.rush.green, fontWeight: FontWeight.w700)),
                    ],
                  ),
                  style: context.rush.small.copyWith(color: context.rush.snow),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 8),
                RushButton('Race', expand: true, icon: Icons.flag, onPressed: go),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RankCard extends ConsumerWidget {
  const _RankCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    return Align(
      alignment: Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 320),
        child: InkWell(
          onTap: () => open(context, const CareerScreen(tab: CareerTab.rank)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(save.profileName, style: context.rush.title, maxLines: 1, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 4),
              const RankProgress(),
            ],
          ),
        ),
      ),
    );
  }
}

/// Current rank, with how far the next one is.
class RankProgress extends ConsumerWidget {
  const RankProgress({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final rank = catalog.rank(save.rankId);
    final index = catalog.rankIndex(save.rankId);
    final next = index + 1 < catalog.ranks.length ? catalog.ranks[index + 1] : null;
    final fill = next == null ? 1.0 : (save.reputation - rank.reputation) / (next.reputation - rank.reputation);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          next == null ? rank.name : '${rank.name}  ·  ${credits(next.reputation - save.reputation)} reputation to ${next.name}',
          style: context.rush.small.copyWith(color: context.rush.snow),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 5),
        Meter(fill, color: context.rush.green),
      ],
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab(this.label, this.caption, this.icon, this.onTap, {this.last = false});
  final String label;
  final String caption;
  final IconData icon;
  final VoidCallback onTap;
  final bool last;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Padding(
        padding: EdgeInsets.only(right: last ? 0 : 8),
        child: Panel(
          padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 8),
          onTap: onTap,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 21, color: context.rush.electric),
              const SizedBox(width: 7),
              Flexible(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: context.rush.strong, maxLines: 1, overflow: TextOverflow.ellipsis),
                    Text(caption, style: context.rush.small.copyWith(fontSize: 11.5), maxLines: 1, overflow: TextOverflow.ellipsis),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
