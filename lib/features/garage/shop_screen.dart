import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import 'garage_screen.dart';

/// Cars for sale, plus the way into parts for the car being driven.
class ShopScreen extends ConsumerStatefulWidget {
  const ShopScreen({super.key});

  @override
  ConsumerState<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends ConsumerState<ShopScreen> {
  String _category = 'all';

  @override
  Widget build(BuildContext context) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final cars = catalog.cars.where((c) => !save.ownedCarIds.contains(c.id) && (_category == 'all' || c.category == _category)).toList()
      ..sort((a, b) => a.price.compareTo(b.price));
    final active = catalog.car(save.activeCarId);
    return RushPage(
      title: 'Shop',
      child: Column(
        children: [
          Row(
            children: [
              Expanded(child: Choices<String>(options: const {'all': 'All cars', ...categoryNames}, value: _category, onChanged: (c) => setState(() => _category = c))),
              const SizedBox(width: 8),
              RushButton('Upgrade ${active.name}', quiet: true, icon: Icons.build, onPressed: () => open(context, const GarageScreen(tab: GarageTab.upgrades))),
            ],
          ),
          const SizedBox(height: 10),
          Expanded(
            child: cars.isEmpty
                ? Center(child: Text('You own every car in this class.', style: context.rush.body))
                : GridView.builder(
                    padding: const EdgeInsets.only(bottom: 14),
                    gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 250, mainAxisExtent: 170, crossAxisSpacing: 10, mainAxisSpacing: 10),
                    itemCount: cars.length,
                    itemBuilder: (_, i) {
                      final car = cars[i];
                      final locked = !catalog.rankAtLeast(save.rankId, car.requiredRank);
                      return Panel(
                        onTap: () => open(context, GarageScreen(carId: car.id)),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(child: Center(child: CarArt(car.id, locked: locked))),
                            Text(car.name, style: context.rush.strong),
                            Row(
                              children: [
                                Icon(locked ? Icons.lock : Icons.toll, size: 15, color: locked ? context.rush.muted : context.rush.amber),
                                const SizedBox(width: 5),
                                Expanded(
                                  child: Text(
                                    locked ? catalog.rank(car.requiredRank).name : credits(car.price),
                                    style: context.rush.small.copyWith(color: locked ? context.rush.muted : (save.credits >= car.price ? context.rush.green : context.rush.snow)),
                                  ),
                                ),
                                Text(categoryNames[car.category]!, style: context.rush.small),
                              ],
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
