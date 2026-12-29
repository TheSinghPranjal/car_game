import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app/theme.dart' as theme;
import '../../app_state.dart';
import '../../domain/career_service.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../home/home_screen.dart';

const _reasons = {'timeout': 'Out of time', 'eliminated': 'Eliminated', 'dnf': 'Did not finish'};

class ResultsView extends ConsumerWidget {
  const ResultsView({super.key, required this.cityId, required this.title, required this.result, this.outcome, this.credits = 0, this.reputation = 0, this.oldRank, this.oldBestMs, this.onAgain});
  final String cityId;
  final String title;
  final Map<String, dynamic> result;
  final RewardOutcome? outcome;
  final int credits;
  final int reputation;
  final String? oldRank;
  final num? oldBestMs;
  final VoidCallback? onAgain;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalog = ref.watch(gameProvider).catalog!;
    final finished = result['finished'] == true;
    final position = (result['position'] as num?)?.toInt() ?? 0;
    final time = result['timeMs'] as num?;
    final drift = result['mode'] == 'drift';
    final solo = drift || result['mode'] == 'time_trial' || result['mode'] == 'checkpoint';
    final record = finished && !drift && outcome != null && time != null && (oldBestMs == null || time < oldBestMs!);
    final rankUp = outcome != null && oldRank != null && outcome!.rankId != oldRank ? catalog.rank(outcome!.rankId) : null;
    final headline = !finished
        ? _reasons[result['reason']] ?? 'Race over'
        : solo
            ? (result['medal'] == 'none' ? 'Finished' : '${'${result['medal']}'.toUpperCase()} MEDAL')
            : position == 1
                ? 'YOU WIN'
                : 'P$position';

    return Stack(
      fit: StackFit.expand,
      children: [
        ColoredBox(color: context.rush.bg),
        CityBackdrop(cityId, strength: 0.45),
        SafeArea(
          minimum: const EdgeInsets.fromLTRB(28, 18, 28, 18),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: context.rush.title),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          Flexible(
                            child: FittedBox(
                              child: Text(headline, style: context.rush.display.copyWith(fontSize: 56, color: finished ? (position == 1 ? context.rush.amber : context.rush.snow) : context.rush.red)),
                            ),
                          ),
                          if (finished) ...[const SizedBox(width: 12), MedalIcon(result['medal'] as String?, size: 52)],
                        ],
                      ),
                      const SizedBox(height: 16),
                      Wrap(
                        spacing: 30,
                        runSpacing: 12,
                        children: [
                          if (drift) Fact('Drift score', theme.credits((result['driftScore'] as num?) ?? 0)) else Fact('Time', raceTime(time)),
                          if (record)
                            Fact('New best', oldBestMs == null ? 'First time' : '−${((oldBestMs! - time) / 1000).toStringAsFixed(2)} s', color: context.rush.green)
                          else if (oldBestMs != null && !drift)
                            Fact('Your best', raceTime(oldBestMs)),
                          Fact('Top speed', '${result['topSpeed'] ?? 0} km/h'),
                          Fact('Contacts', '${result['collisions'] ?? 0}'),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 24),
              SizedBox(
                width: 330,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: ListView(
                        children: [
                          if (outcome != null) ...[
                            Row(
                              children: [
                                Expanded(child: Fact('Credits', '+${theme.credits(credits)}', color: context.rush.amber)),
                                Expanded(child: Fact('Reputation', '+${theme.credits(reputation)}')),
                              ],
                            ),
                            const SizedBox(height: 12),
                            const RankProgress(),
                            const SizedBox(height: 14),
                          ],
                          if (rankUp != null) InfoRow(title: 'Promoted to ${rankUp.name}', leading: Icon(Icons.military_tech, color: context.rush.amber)),
                          for (final id in outcome?.unlockedCars ?? const <String>[])
                            InfoRow(title: '${catalog.car(id).name} is yours', subtitle: 'Waiting in the garage', leading: SizedBox(width: 92, height: 48, child: CarArt(id))),
                          for (final id in outcome?.unlockedCities ?? const <String>[])
                            InfoRow(
                              title: '${catalog.city(id).name} is open',
                              leading: SizedBox(width: 92, height: 48, child: ClipRRect(borderRadius: BorderRadius.circular(6), child: CityArt(id))),
                            ),
                          for (final m in outcome?.messages.where((m) => !m.startsWith('Unlocked') && m != 'Victory purse') ?? const <String>[])
                            InfoRow(title: m, leading: Icon(Icons.check_circle, color: context.rush.green)),
                        ],
                      ),
                    ),
                    Row(
                      children: [
                        if (onAgain != null) ...[
                          Expanded(child: RushButton('Race again', quiet: true, expand: true, onPressed: onAgain)),
                          const SizedBox(width: 10),
                        ],
                        Expanded(child: RushButton('Continue', expand: true, onPressed: () => Navigator.pop(context))),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
