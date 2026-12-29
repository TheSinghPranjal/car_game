import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../domain/career_service.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../race/race_screen.dart';
import 'event_screen.dart';

/// One city: its events, and its streets to roam.
class CityScreen extends ConsumerStatefulWidget {
  const CityScreen({super.key, required this.cityId});
  final String cityId;

  @override
  ConsumerState<CityScreen> createState() => _CityScreenState();
}

class _CityScreenState extends ConsumerState<CityScreen> {
  String _mode = 'all';

  @override
  Widget build(BuildContext context) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final career = CareerService(catalog);
    final city = catalog.city(widget.cityId);
    final events = catalog.races.where((r) => r.cityId == city.id).toList();
    final modes = {for (final r in events) r.mode};
    final shown = events.where((r) => _mode == 'all' || r.mode == _mode).toList();
    final tracks = catalog.tracks.where((t) => t.cityId == city.id).toList();

    return RushPage(
      title: city.name,
      backdrop: CityBackdrop(city.id, strength: 0.4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            flex: 3,
            child: Column(
              children: [
                Align(
                  alignment: Alignment.centerLeft,
                  child: Choices<String>(
                    options: {'all': 'All events', for (final m in modes) m: modeNames[m] ?? m},
                    value: _mode,
                    onChanged: (m) => setState(() => _mode = m),
                  ),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.only(bottom: 14),
                    children: [
                      for (final r in shown)
                        InfoRow(
                          title: r.name,
                          subtitle: career.raceLock(save, r) ??
                              '${modeNames[r.mode]}  ·  ${credits(r.purse)} CR  ·  ${save.raceRecords[r.id] == null ? 'Not raced yet' : 'Best P${save.raceRecords[r.id]!['bestPosition']}, ${raceTime(save.raceRecords[r.id]!['bestTimeMs'] as num?)}'}',
                          dimmed: !career.canEnter(save, r),
                          leading: Icon(career.canEnter(save, r) ? modeIcons[r.mode] : Icons.lock, color: context.rush.electric),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [Difficulty(r.difficulty), const SizedBox(width: 8), MedalIcon(save.raceRecords[r.id]?['medal'] as String?)],
                          ),
                          onTap: () => open(context, EventScreen(raceId: r.id)),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            flex: 2,
            child: ListView(
              padding: const EdgeInsets.only(bottom: 14),
              children: [
                const SizedBox(height: 12),
                Text('Free drive', style: context.rush.title),
                Text('No race, open streets and traffic.', style: context.rush.small),
                const SizedBox(height: 10),
                for (final t in tracks)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Panel(
                      onTap: () => open(context, RaceScreen(mode: 'freedrive', cityId: city.id, trackId: t.id)),
                      child: Row(
                        children: [
                          SizedBox(width: 74, height: 54, child: TrackMap(t)),
                          const SizedBox(width: 10),
                          Expanded(child: Text(t.name, style: context.rush.strong)),
                          Icon(Icons.play_arrow, color: context.rush.electric),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
