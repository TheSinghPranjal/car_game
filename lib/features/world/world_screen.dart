import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../domain/career_service.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import 'city_screen.dart';

class WorldScreen extends ConsumerWidget {
  const WorldScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final career = CareerService(catalog);
    return RushPage(
      title: 'World map',
      child: LayoutBuilder(
        builder: (_, box) {
          // Phones scroll one tall row sideways; tablets have room for two rows.
          final rows = box.maxHeight > 560 ? 2 : 1;
          final height = (box.maxHeight - 14 - (rows - 1) * 12) / rows;
          return GridView.builder(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.only(bottom: 14),
            itemCount: catalog.cities.length,
            gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: rows,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
              mainAxisExtent: (height * 0.95).clamp(230, 420),
            ),
            itemBuilder: (_, i) {
              final city = catalog.cities[i];
              final unlocked = save.unlockedCityIds.contains(city.id);
              final done = career.cityCompletion(save, city.id);
              final events = catalog.races.where((r) => r.cityId == city.id).length;
              final rank = catalog.rank(city.unlockRank);
              return Panel(
                padding: EdgeInsets.zero,
                onTap: () => unlocked
                    ? open(context, CityScreen(cityId: city.id))
                    : notify(context, '${city.name} opens at ${rank.name} rank. You need ${credits(rank.reputation - save.reputation)} more reputation.'),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(child: CityArt(city.id, locked: !unlocked)),
                    Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(city.name, style: context.rush.title),
                          Text(city.tagline, style: context.rush.small, maxLines: 1, overflow: TextOverflow.ellipsis),
                          const SizedBox(height: 10),
                          if (unlocked) ...[
                            Meter(done, color: context.rush.amber),
                            const SizedBox(height: 5),
                            Text('$events events  ·  ${(done * 100).round()}% won', style: context.rush.small),
                          ] else
                            Row(
                              children: [
                                Icon(Icons.lock, size: 16, color: context.rush.muted),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text('Opens at ${rank.name}, ${credits(rank.reputation)} REP', style: context.rush.small.copyWith(color: context.rush.snow)),
                                ),
                              ],
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }
}
