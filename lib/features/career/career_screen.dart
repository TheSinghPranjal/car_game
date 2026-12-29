import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../data/models.dart';
import '../../domain/career_service.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../home/home_screen.dart';
import '../world/event_screen.dart';

enum CareerTab { overview, cups, rivals, missions, rank, awards }

class CareerScreen extends ConsumerStatefulWidget {
  const CareerScreen({super.key, this.tab = CareerTab.overview});
  final CareerTab tab;

  @override
  ConsumerState<CareerScreen> createState() => _CareerScreenState();
}

class _CareerScreenState extends ConsumerState<CareerScreen> {
  late CareerTab _tab = widget.tab;

  @override
  Widget build(BuildContext context) {
    return RushPage(
      title: 'Career',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Choices<CareerTab>(
            options: const {
              CareerTab.overview: 'Overview',
              CareerTab.cups: 'Championships',
              CareerTab.rivals: 'Rivals',
              CareerTab.missions: 'Missions',
              CareerTab.rank: 'Ranks',
              CareerTab.awards: 'Awards',
            },
            value: _tab,
            onChanged: (t) => setState(() => _tab = t),
          ),
          const SizedBox(height: 12),
          Expanded(
            child: switch (_tab) {
              CareerTab.overview => const _Overview(),
              CareerTab.cups => const _Cups(),
              CareerTab.rivals => const _Rivals(),
              CareerTab.missions => const _Missions(),
              CareerTab.rank => const _Ranks(),
              CareerTab.awards => const _Awards(),
            },
          ),
        ],
      ),
    );
  }
}

/// Two columns on wide screens, one on narrow.
class _Columns extends StatelessWidget {
  const _Columns({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (_, box) {
        if (box.maxWidth < 640) return ListView(padding: const EdgeInsets.only(bottom: 14), children: children);
        return SingleChildScrollView(
          padding: const EdgeInsets.only(bottom: 14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final side in [0, 1]) ...[
                if (side == 1) const SizedBox(width: 12),
                Expanded(child: Column(children: [for (var i = side; i < children.length; i += 2) children[i]])),
              ],
            ],
          ),
        );
      },
    );
  }
}

class _Overview extends ConsumerWidget {
  const _Overview();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final next = CareerService(catalog).nextRace(save);
    final medals = save.raceRecords.values.map((r) => r['medal']).toList();
    return ListView(
      padding: const EdgeInsets.only(bottom: 14),
      children: [
        ConstrainedBox(constraints: const BoxConstraints(maxWidth: 520), child: const RankProgress()),
        const SizedBox(height: 18),
        Wrap(
          spacing: 36,
          runSpacing: 14,
          children: [
            Fact('Wins', '${save.wins}'),
            Fact('Races finished', '${save.racesFinished}'),
            Fact('Cars owned', '${save.ownedCarIds.length} of ${catalog.cars.length}'),
            Fact('Cities open', '${save.unlockedCityIds.length} of ${catalog.cities.length}'),
            Fact('Free drive', '${(save.freeDriveMeters / 1000).toStringAsFixed(1)} km'),
            for (final m in const ['gold', 'silver', 'bronze'])
              Fact('${m[0].toUpperCase()}${m.substring(1)} medals', '${medals.where((x) => x == m).length}', color: context.rush.medals[m]!),
          ],
        ),
        const SizedBox(height: 18),
        InfoRow(
          title: 'Next event: ${next.name}',
          subtitle: '${modeNames[next.mode]} in ${catalog.city(next.cityId).name}',
          leading: Icon(modeIcons[next.mode], color: context.rush.electric),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => open(context, EventScreen(raceId: next.id)),
        ),
      ],
    );
  }
}

class _Cups extends ConsumerWidget {
  const _Cups();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final career = CareerService(catalog);
    return _Columns(
      children: [
        for (final cup in catalog.championships)
          () {
            final state = save.championships[cup.id] as Map?;
            final done = (state?['done'] as List?) ?? const [];
            final races = cup.raceIds.map(catalog.race).toList();
            final next = races.where((r) => !done.contains(r.id)).firstOrNull;
            final locked = !catalog.rankAtLeast(save.rankId, cup.requiredRank);
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Panel(
                onTap: next == null ? null : () => open(context, EventScreen(raceId: next.id)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text(cup.name, style: context.rush.strong)),
                        Icon(next == null ? Icons.emoji_events : (locked ? Icons.lock : Icons.chevron_right), color: next == null ? context.rush.amber : context.rush.muted, size: 21),
                      ],
                    ),
                    Text(
                      locked ? 'Opens at ${catalog.rank(cup.requiredRank).name}' : '${state?['points'] ?? 0} points  ·  Prize ${credits(cup.rewardCredits)} CR, ${cup.rewardRep} REP',
                      style: context.rush.small,
                    ),
                    const SizedBox(height: 8),
                    for (final r in races)
                      Padding(
                        padding: const EdgeInsets.only(top: 3),
                        child: Row(
                          children: [
                            Icon(done.contains(r.id) ? Icons.check_circle : Icons.circle_outlined, size: 16, color: done.contains(r.id) ? context.rush.green : context.rush.muted),
                            const SizedBox(width: 8),
                            Expanded(child: Text(r.name, style: context.rush.small.copyWith(color: context.rush.snow))),
                            if (!career.canEnter(save, r)) Icon(Icons.lock, size: 14, color: context.rush.muted),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            );
          }(),
      ],
    );
  }
}

class _Rivals extends ConsumerWidget {
  const _Rivals();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    return _Columns(
      children: [
        for (final rival in catalog.rivals)
          () {
            final races = catalog.races.where((r) => r.rivalId == rival.id).toList();
            final won = races.where((r) => save.raceRecords[r.id]?['bestPosition'] == 1).length;
            final next = races.where((r) => save.raceRecords[r.id]?['bestPosition'] != 1).firstOrNull ?? races.firstOrNull;
            return InfoRow(
              title: rival.name,
              subtitle: '“${rival.bark}”\n${rival.personality[0].toUpperCase()}${rival.personality.substring(1)} driver from ${catalog.city(rival.cityId).name}'
                  '${races.isEmpty ? '' : '\nBeaten in $won of ${races.length}'}',
              leading: SizedBox(width: 92, height: 50, child: CarArt(rival.carId, stock: true)),
              trailing: Difficulty(rival.difficulty),
              onTap: next == null ? null : () => open(context, EventScreen(raceId: next.id)),
            );
          }(),
      ],
    );
  }
}

class _Missions extends ConsumerWidget {
  const _Missions();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    Widget row(MissionDef m, bool done, {bool daily = false}) => InfoRow(
          title: daily ? 'Today: ${m.name}' : m.name,
          subtitle: '${m.desc}\n${credits(m.credits)} CR, ${m.rep} REP',
          leading: Icon(done ? Icons.check_circle : (daily ? Icons.today : Icons.circle_outlined), color: done ? context.rush.green : context.rush.amber),
        );
    return _Columns(
      children: [
        for (final m in catalog.dailies) row(m, save.missions[CareerService.dailyKey(m)] == true, daily: true),
        for (final m in catalog.missions) row(m, save.missions[m.id] == true),
      ],
    );
  }
}

class _Ranks extends ConsumerWidget {
  const _Ranks();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final current = catalog.rankIndex(save.rankId);
    return _Columns(
      children: [
        for (final (i, rank) in catalog.ranks.indexed)
          () {
            final cities = catalog.cities.where((c) => c.unlockRank == rank.id).map((c) => c.name);
            final cars = catalog.cars.where((c) => c.requiredRank == rank.id).length;
            return InfoRow(
              title: i == current ? '${rank.name} (you)' : rank.name,
              subtitle: ['${credits(rank.reputation)} REP', if (cities.isNotEmpty) 'Opens ${cities.join(' and ')}', if (cars > 0) '$cars cars for sale'].join('\n'),
              dimmed: i > current,
              leading: Icon(i <= current ? Icons.military_tech : Icons.lock, color: i <= current ? context.rush.amber : context.rush.muted),
            );
          }(),
      ],
    );
  }
}

class _Awards extends ConsumerWidget {
  const _Awards();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    return _Columns(
      children: [
        for (final a in game.catalog!.achievements)
          InfoRow(
            title: a.name,
            subtitle: '${a.desc}\n${credits(a.credits)} CR',
            dimmed: !save.achievements.contains(a.id),
            leading: Icon(save.achievements.contains(a.id) ? Icons.emoji_events : Icons.lock_outline, color: context.rush.amber),
          ),
      ],
    );
  }
}
