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

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save;
    final catalog = game.catalog;
    if (save == null || catalog == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final next = CareerService(catalog).nextRace(save);
    final car = catalog.car(save.activeCarId);

    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          CityBackdrop(next.cityId, strength: 0.6),
          SafeArea(
            minimum: const EdgeInsets.fromLTRB(20, 12, 20, 14),
            child: Column(
              children: [
                Row(
                  children: [
                    const Expanded(child: _RankCard()),
                    const Wallet(),
                    const SizedBox(width: 6),
                    IconButton(tooltip: 'Settings', icon: const Icon(Icons.settings), onPressed: () => open(context, const SettingsScreen())),
                  ],
                ),
                Expanded(
                  child: Row(
                    children: [
                      Expanded(
                        flex: 6,
                        child: Semantics(
                          button: true,
                          label: '${car.name}. Open garage',
                          child: GestureDetector(
                            onTap: () => open(context, const GarageScreen()),
                            child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Center(child: CarArt(car.id))),
                          ),
                        ),
                      ),
                      Expanded(
                        flex: 4,
                        child: SingleChildScrollView(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(next.name, style: Rush.display),
                              const SizedBox(height: 4),
                              Text('${modeNames[next.mode]} in ${catalog.city(next.cityId).name}', style: Rush.body),
                              Text('Win ${credits(next.purse)} CR and ${next.reputation} REP', style: Rush.body.copyWith(color: Rush.amber)),
                              const SizedBox(height: 14),
                              RushButton('Race', large: true, icon: Icons.flag, onPressed: () => open(context, EventScreen(raceId: next.id))),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Row(
                  children: [
                    _Tab('World', Icons.public, () => open(context, const WorldScreen())),
                    _Tab('Career', Icons.emoji_events, () => open(context, const CareerScreen())),
                    _Tab('Garage', Icons.garage, () => open(context, const GarageScreen())),
                    _Tab('Shop', Icons.storefront, () => open(context, const ShopScreen())),
                    _Tab('Friends', Icons.wifi_tethering, () => open(context, const LanHubScreen()), last: true),
                  ],
                ),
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
              Text(save.profileName, style: Rush.title, maxLines: 1, overflow: TextOverflow.ellipsis),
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
          next == null ? rank.name : '${rank.name}  ·  ${credits(next.reputation - save.reputation)} REP to ${next.name}',
          style: Rush.small.copyWith(color: Rush.snow),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 5),
        Meter(fill, color: Rush.amber),
      ],
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab(this.label, this.icon, this.onTap, {this.last = false});
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final bool last;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Padding(
        padding: EdgeInsets.only(right: last ? 0 : 8),
        child: Panel(
          color: const Color(0xE6121A27),
          padding: const EdgeInsets.symmetric(vertical: 11, horizontal: 4),
          onTap: onTap,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 21, color: Rush.electric),
              const SizedBox(width: 7),
              Flexible(child: Text(label, style: Rush.strong, maxLines: 1, overflow: TextOverflow.ellipsis)),
            ],
          ),
        ),
      ),
    );
  }
}
