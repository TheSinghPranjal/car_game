import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../domain/career_service.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../garage/garage_screen.dart';
import '../race/race_screen.dart';

/// Race preparation: the route, the stakes and the car.
class EventScreen extends ConsumerStatefulWidget {
  const EventScreen({super.key, required this.raceId});
  final String raceId;

  @override
  ConsumerState<EventScreen> createState() => _EventScreenState();
}

class _EventScreenState extends ConsumerState<EventScreen> {
  late String _time = '${ref.read(gameProvider).save!.settings['timeOfDay'] ?? 'day'}';

  @override
  Widget build(BuildContext context) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final race = catalog.race(widget.raceId);
    final track = catalog.track(race.trackId);
    final lock = CareerService(catalog).raceLock(save, race);
    final record = save.raceRecords[race.id];
    final rival = race.rivalId == null ? null : catalog.rivals.where((r) => r.id == race.rivalId).firstOrNull;
    final car = catalog.car(save.activeCarId);
    final prize = race.unlockCarId != null && !save.ownedCarIds.contains(race.unlockCarId) ? catalog.car(race.unlockCarId!) : null;

    return RushPage(
      title: race.name,
      backdrop: CityBackdrop(race.cityId, strength: 0.3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            flex: 5,
            child: Column(
              children: [
                Expanded(child: TrackMap(track)),
                Text(track.name, style: context.rush.strong),
                Text('${catalog.city(race.cityId).name}${track.closed ? '  ·  ${race.laps} ${race.laps == 1 ? 'lap' : 'laps'}' : '  ·  Point to point'}', style: context.rush.small),
                const SizedBox(height: 14),
              ],
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            flex: 6,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: ListView(
                    children: [
                      Row(children: [Icon(modeIcons[race.mode], color: context.rush.electric), const SizedBox(width: 8), Text(modeNames[race.mode] ?? race.mode, style: context.rush.title), const SizedBox(width: 12), Difficulty(race.difficulty)]),
                      const SizedBox(height: 4),
                      Text(modeRules[race.mode] ?? '', style: context.rush.body.copyWith(color: context.rush.muted)),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 26,
                        runSpacing: 8,
                        children: [
                          Fact('Win', '${credits(race.purse)} CR', color: context.rush.amber),
                          Fact('Reputation', '+${race.reputation}'),
                          if (race.opponents > 0) Fact('Rivals', '${race.opponents}'),
                          if (race.timeLimitSec > 0) Fact('Time allowed', '${race.timeLimitSec} s'),
                          if (record != null) Fact('Your best', 'P${record['bestPosition']}  ${raceTime(record['bestTimeMs'] as num?)}'),
                        ],
                      ),
                      if (rival != null) ...[
                        const SizedBox(height: 12),
                        InfoRow(
                          title: rival.name,
                          subtitle: '“${rival.bark}”  Drives ${catalog.car(rival.carId).name}.',
                          leading: SizedBox(width: 74, height: 38, child: CarArt(rival.carId, stock: true)),
                        ),
                      ],
                      if (prize != null) ...[
                        const SizedBox(height: 12),
                        InfoRow(title: 'Win and keep the ${prize.name}', leading: SizedBox(width: 74, height: 38, child: CarArt(prize.id))),
                      ],
                      const SizedBox(height: 6),
                      Choices<String>(options: timeNames, value: _time, onChanged: (t) => setState(() => _time = t)),
                      const SizedBox(height: 10),
                    ],
                  ),
                ),
                Row(
                  children: [
                    Expanded(
                      child: Panel(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        onTap: () => open(context, const GarageScreen()),
                        child: Row(
                          children: [
                            SizedBox(width: 76, height: 46, child: CarArt(car.id)),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [Text(car.name, style: context.rush.strong, maxLines: 1, overflow: TextOverflow.ellipsis), Text('Change car', style: context.rush.small)],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    RushButton(
                      lock == null ? 'Race' : 'Locked',
                      large: true,
                      icon: lock == null ? null : Icons.lock,
                      onPressed: lock != null
                          ? null
                          : () => open(context, RaceScreen(mode: 'race', cityId: race.cityId, trackId: race.trackId, raceId: race.id, timeOfDay: _time)),
                    ),
                  ],
                ),
                if (lock != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('$lock to enter.', style: context.rush.small)),
                const SizedBox(height: 14),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
