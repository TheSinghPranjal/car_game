import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../data/catalog.dart';
import '../../data/models.dart';
import '../../data/player_save.dart';
import '../../domain/career_service.dart';
import '../../domain/performance.dart';
import '../../domain/upgrade_math.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import 'studio_view.dart';

enum GarageTab { car, upgrades, style }

CarPerformance performanceFor(GameCatalog catalog, PlayerSave save, CarDef car, {Map<String, int>? levels}) {
  final fitted = levels ?? save.upgradesFor(car.id);
  final stats = applyUpgrades(
    base: car.stats,
    levels: fitted,
    categories: catalog.upgrades,
    customization: save.lookFor(car.id),
    customTable: catalog.customization,
  );
  final perLevel = catalog.upgrades.where((c) => c.id == 'transmission').firstOrNull?.effects['shiftTime'] ?? 0;
  return CarPerformance.of(stats, shiftTime: (0.28 + perLevel * (fitted['transmission'] ?? 0)).clamp(0.08, 0.28));
}

/// Showroom, collection, upgrades and styling around one live car.
class GarageScreen extends ConsumerStatefulWidget {
  const GarageScreen({super.key, this.tab = GarageTab.car, this.carId});
  final GarageTab tab;
  final String? carId;

  @override
  ConsumerState<GarageScreen> createState() => _GarageScreenState();
}

class _GarageScreenState extends ConsumerState<GarageScreen> {
  late GarageTab _tab = widget.tab;
  late String _carId = widget.carId ?? ref.read(gameProvider).save!.activeCarId;
  String _category = 'owned';

  /// Unbought part being tried on, as kind to id.
  Map<String, String> _trying = {};

  @override
  Widget build(BuildContext context) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final car = catalog.car(_carId);
    final owned = save.ownedCarIds.contains(car.id);
    final tab = owned ? _tab : GarageTab.car;
    final look = {...save.lookFor(car.id), ..._trying};
    if ((look['paint'] ?? '').isEmpty) look['paint'] = catalog.defaultPaint(car);

    return RushPage(
      title: 'Garage',
      actions: [
        Choices<GarageTab>(
          options: {GarageTab.car: 'Car', if (owned) GarageTab.upgrades: 'Upgrades', if (owned) GarageTab.style: 'Style'},
          value: tab,
          onChanged: (t) => setState(() {
            _tab = t;
            _trying = {};
          }),
        ),
        const SizedBox(width: 10),
      ],
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: Column(
              children: [
                Expanded(child: StudioView(carId: car.id, look: look)),
                if (tab == GarageTab.car) _strip(catalog, save),
                const SizedBox(height: 10),
              ],
            ),
          ),
          const SizedBox(width: 14),
          SizedBox(
            width: (MediaQuery.sizeOf(context).width * 0.38).clamp(280, 440),
            child: switch (tab) {
              GarageTab.car => _CarPanel(car: car, onOwned: () => setState(() {})),
              GarageTab.upgrades => _UpgradePanel(car: car),
              GarageTab.style => _StylePanel(
                  car: car,
                  look: look,
                  onTry: (kind, id) => setState(() => _trying = {kind: id}),
                  onFitted: () => setState(() => _trying = {}),
                ),
            },
          ),
        ],
      ),
    );
  }

  Widget _strip(GameCatalog catalog, PlayerSave save) {
    final cars = catalog.cars.where((c) => _category == 'owned' ? save.ownedCarIds.contains(c.id) : c.category == _category).toList();
    return Column(
      children: [
        const SizedBox(height: 8),
        Choices<String>(options: const {'owned': 'Owned', ...categoryNames}, value: _category, onChanged: (c) => setState(() => _category = c)),
        const SizedBox(height: 8),
        SizedBox(
          height: 72,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: cars.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (_, i) {
              final c = cars[i];
              return SizedBox(
                width: 122,
                child: Semantics(
                  label: c.name,
                  child: Panel(
                    padding: const EdgeInsets.all(4),
                    selected: c.id == _carId,
                    onTap: () => setState(() {
                      _carId = c.id;
                      _trying = {};
                    }),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        CarArt(c.id, locked: !save.ownedCarIds.contains(c.id)),
                        if (c.id == save.activeCarId)
                          Align(alignment: Alignment.topRight, child: Icon(Icons.check_circle, size: 17, color: context.rush.green))
                        else if (!save.ownedCarIds.contains(c.id))
                          Align(alignment: Alignment.topRight, child: Icon(Icons.lock, size: 15, color: context.rush.muted)),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _CarPanel extends ConsumerWidget {
  const _CarPanel({required this.car, required this.onOwned});
  final CarDef car;
  final VoidCallback onOwned;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final p = performanceFor(catalog, save, car);
    final owned = save.ownedCarIds.contains(car.id);
    final active = save.activeCarId == car.id;
    final rankOk = catalog.rankAtLeast(save.rankId, car.requiredRank);
    final rank = catalog.rank(car.requiredRank);
    final prize = catalog.races.where((r) => r.unlockCarId == car.id).firstOrNull;
    final short = car.price - save.credits;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(car.name, style: context.rush.display, maxLines: 1, overflow: TextOverflow.ellipsis),
        Text('${categoryNames[car.category]}  ·  Rating ${p.rating}', style: context.rush.small),
        const SizedBox(height: 10),
        Expanded(child: SingleChildScrollView(child: PerformanceBars(p))),
        if (!owned) ...[
          Text(
            [
              if (!rankOk) 'Needs ${rank.name} rank (${credits(rank.reputation)} REP).',
              if (prize != null) 'Or win ${prize.name} to get it free.',
              if (rankOk && short > 0) 'You need ${credits(short)} more credits.',
            ].join(' '),
            style: context.rush.small,
          ),
          const SizedBox(height: 8),
        ],
        if (owned)
          RushButton(
            active ? 'Your current car' : 'Drive this car',
            expand: true,
            icon: active ? Icons.check : null,
            onPressed: active ? null : () => ref.read(gameProvider.notifier).selectCar(car.id),
          )
        else
          RushButton(
            'Buy for ${credits(car.price)}',
            expand: true,
            icon: rankOk ? Icons.toll : Icons.lock,
            onPressed: !rankOk || short > 0 ? null : () => _buy(context, ref),
          ),
        const SizedBox(height: 12),
      ],
    );
  }

  Future<void> _buy(BuildContext context, WidgetRef ref) async {
    final save = ref.read(gameProvider).save!;
    final yes = await confirm(
      context,
      title: 'Buy ${car.name}?',
      body: 'It costs ${credits(car.price)} credits. You will have ${credits(save.credits - car.price)} left.',
      action: 'Buy',
    );
    if (!yes) return;
    final game = ref.read(gameProvider.notifier);
    if (!await game.buyCar(car.id)) return;
    await game.selectCar(car.id);
    onOwned();
    if (context.mounted) notify(context, '${car.name} is yours, and ready to drive');
  }
}

class PerformanceBars extends StatelessWidget {
  const PerformanceBars(this.now, {super.key, this.next});
  final CarPerformance now;
  final CarPerformance? next;

  @override
  Widget build(BuildContext context) {
    String step(double a, double? b, String unit, [int digits = 0]) {
      final from = a.toStringAsFixed(digits);
      final to = b?.toStringAsFixed(digits);
      return to == null || to == from ? '$from$unit' : '$from → $to$unit';
    }

    return Column(
      children: [
        StatRow('Top speed', step(now.topKmh, next?.topKmh, ' km/h'), now.speedBar, preview: next?.speedBar),
        StatRow('0–100 km/h', step(now.to100, next?.to100, ' s', 1), now.accelBar, preview: next?.accelBar),
        StatRow('Grip', step(now.stats.grip * 100, next == null ? null : next!.stats.grip * 100, ''), now.gripBar, preview: next?.gripBar),
        StatRow('Braking from 100', step(now.brakeMetres, next?.brakeMetres, ' m'), now.brakeBar, preview: next?.brakeBar),
        StatRow('Off-road', step(now.stats.offroad * 100, next == null ? null : next!.stats.offroad * 100, ''), now.offroadBar, preview: next?.offroadBar),
        StatRow('Drift', step(now.stats.driftBias * 100, next == null ? null : next!.stats.driftBias * 100, ''), now.driftBar, preview: next?.driftBar),
      ],
    );
  }
}

const _upgradeIcons = {
  'engine': Icons.speed,
  'transmission': Icons.settings,
  'tires': Icons.trip_origin,
  'brakes': Icons.album,
  'suspension': Icons.height,
  'nitro': Icons.local_fire_department,
  'weight': Icons.fitness_center,
};

const _upgradeEffects = {
  'engine': 'Quicker, with a higher top speed',
  'transmission': 'Faster gear changes',
  'tires': 'More grip and control in a drift',
  'brakes': 'Stops in less distance',
  'suspension': 'More grip, better on loose ground',
  'nitro': 'A stronger boost',
  'weight': 'Lighter in every direction',
};

class _UpgradePanel extends ConsumerStatefulWidget {
  const _UpgradePanel({required this.car});
  final CarDef car;

  @override
  ConsumerState<_UpgradePanel> createState() => _UpgradePanelState();
}

class _UpgradePanelState extends ConsumerState<_UpgradePanel> {
  String _picked = 'engine';

  @override
  Widget build(BuildContext context) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final car = widget.car;
    final cat = catalog.upgrades.firstWhere((c) => c.id == _picked);
    final levels = save.upgradesFor(car.id);
    final level = levels[cat.id] ?? 0;
    final maxed = level >= cat.maxLevel;
    final now = performanceFor(catalog, save, car);
    final next = maxed ? null : performanceFor(catalog, save, car, levels: {...levels, cat.id: level + 1});
    final lock = maxed ? null : CareerService(catalog).upgradeLock(save, car.id, cat.id);
    final cost = maxed ? 0 : cat.costForLevel(level + 1);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            for (final (i, c) in catalog.upgrades.indexed) ...[
              if (i > 0) const SizedBox(width: 4),
              Expanded(
                child: Semantics(
                  label: c.name,
                  button: true,
                  child: Panel(
                    padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 5),
                    selected: c.id == _picked,
                    onTap: () => setState(() => _picked = c.id),
                    child: Column(
                      children: [
                        Icon(_upgradeIcons[c.id], size: 23, color: c.id == _picked ? context.rush.electric : context.rush.snow),
                        const SizedBox(height: 5),
                        Meter((levels[c.id] ?? 0) / c.maxLevel, height: 4, color: context.rush.amber),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 10),
        Text('${cat.name}  ·  level $level of ${cat.maxLevel}', style: context.rush.title),
        Text(_upgradeEffects[cat.id] ?? '', style: context.rush.small),
        const SizedBox(height: 8),
        Expanded(
          child: SingleChildScrollView(
            child: Column(
              children: [
                if (cat.id == 'nitro') StatRow('Boost strength', maxed ? 'Max' : 'Level $level → ${level + 1}', level / cat.maxLevel, preview: maxed ? null : (level + 1) / cat.maxLevel),
                PerformanceBars(now, next: next),
              ],
            ),
          ),
        ),
        if (lock != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text('Next level needs ${lock.name} rank (${credits(lock.reputation)} REP).', style: context.rush.small)),
        RushButton(
          maxed ? 'Fully upgraded' : 'Upgrade for ${credits(cost)}',
          expand: true,
          icon: lock != null ? Icons.lock : Icons.toll,
          onPressed: maxed || lock != null || save.credits < cost
              ? null
              : () async {
                  final yes = await confirm(
                    context,
                    title: '${cat.name} level ${level + 1}?',
                    body: 'It costs ${credits(cost)} credits. You will have ${credits(save.credits - cost)} left.',
                    action: 'Upgrade',
                  );
                  if (!yes) return;
                  final ok = await ref.read(gameProvider.notifier).buyUpgrade(car.id, cat.id);
                  if (context.mounted) notify(context, ok ? '${cat.name} is now level ${level + 1}' : 'Not enough credits');
                },
        ),
        if (!maxed && lock == null && save.credits < cost)
          Padding(padding: const EdgeInsets.only(top: 6), child: Text('You need ${credits(cost - save.credits)} more credits.', style: context.rush.small)),
        const SizedBox(height: 12),
      ],
    );
  }
}

class _StylePanel extends ConsumerWidget {
  const _StylePanel({required this.car, required this.look, required this.onTry, required this.onFitted});
  final CarDef car;
  final Map<String, String> look;
  final void Function(String kind, String id) onTry;
  final VoidCallback onFitted;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final table = game.catalog!.customization;
    final fitted = save.lookFor(car.id);
    final controller = ref.read(gameProvider.notifier);
    final paints = {...car.paints, ...(table['paints'] as List).cast<String>()}.toList();

    Map? pending;
    String? pendingKind;
    for (final (kind, list) in const [('wheels', 'wheels'), ('spoiler', 'spoilers'), ('kit', 'kits')]) {
      final id = look[kind];
      if (id != null && id != (fitted[kind] ?? id)) {
        pending = (table[list] as List).cast<Map>().where((p) => p['id'] == id).firstOrNull;
        pendingKind = kind;
      } else if (id != null && fitted[kind] == null && id != 'stock' && id != 'none') {
        pending = (table[list] as List).cast<Map>().where((p) => p['id'] == id).firstOrNull;
        pendingKind = kind;
      }
    }

    Widget swatches(String kind, List<String> colors) => Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final c in colors)
              Semantics(
                label: c == '#000000' ? 'Off' : 'Colour $c',
                selected: look[kind]?.toUpperCase() == c.toUpperCase(),
                button: true,
                child: InkResponse(
                  radius: 26,
                  onTap: () => controller.setCustomization(car.id, kind, c),
                  child: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: c == '#000000' ? context.rush.raised : hexColor(c),
                      border: Border.all(
                        width: 3,
                        color: (look[kind] ?? '#000000').toUpperCase() == c.toUpperCase() ? context.rush.electric : context.rush.line,
                      ),
                    ),
                    child: c == '#000000' ? Icon(Icons.block, size: 20, color: context.rush.muted) : null,
                  ),
                ),
              ),
          ],
        );

    Widget parts(String kind, String list, String none) => Choices<String>(
          options: {
            for (final p in (table[list] as List).cast<Map>())
              '${p['id']}': p['price'] == 0 || save.ownsPart(car.id, kind, '${p['id']}') ? '${p['name']}' : '${p['name']}  ${credits(p['price'] as num)}',
          },
          value: look[kind] ?? none,
          onChanged: (id) async {
            final part = (table[list] as List).cast<Map>().firstWhere((p) => p['id'] == id);
            if (part['price'] == 0 || save.ownsPart(car.id, kind, id)) {
              await controller.equipPart(car.id, kind, id);
              onFitted();
            } else {
              onTry(kind, id);
            }
          },
        );

    Widget heading(String text) => Padding(padding: const EdgeInsets.only(top: 14, bottom: 8), child: Text(text, style: context.rush.strong));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: ListView(
            children: [
              Text('Paint', style: context.rush.strong),
              const SizedBox(height: 8),
              swatches('paint', paints),
              heading('Wheels'),
              parts('wheels', 'wheels', 'stock'),
              heading('Spoiler'),
              parts('spoiler', 'spoilers', 'none'),
              heading('Body kit'),
              parts('kit', 'kits', 'stock'),
              heading('Window tint'),
              Choices<String>(
                options: {for (final t in (table['tints'] as List? ?? const []).cast<Map>()) '${t['id']}': '${t['name']}'},
                value: look['tint'] ?? 'clear',
                onChanged: (v) => controller.setCustomization(car.id, 'tint', v),
              ),
              heading('Neon underglow'),
              swatches('neon', (table['neon'] as List).cast<String>()),
              heading('Number plate'),
              Choices<String>(
                options: {for (final p in (table['plates'] as List).cast<String>()) p: p},
                value: look['plate'] ?? 'RUSH',
                onChanged: (v) => controller.setCustomization(car.id, 'plate', v),
              ),
              const SizedBox(height: 14),
            ],
          ),
        ),
        if (pending case final part?) ...[
          RushButton(
            save.credits >= (part['price'] as num) ? 'Buy ${part['name']} for ${credits(part['price'] as num)}' : 'You need ${credits((part['price'] as num) - save.credits)} more credits',
            expand: true,
            icon: Icons.toll,
            onPressed: save.credits < (part['price'] as num)
                ? null
                : () async {
                    final ok = await controller.equipPart(car.id, pendingKind!, '${part['id']}');
                    onFitted();
                    if (context.mounted) notify(context, ok ? '${part['name']} fitted' : 'Not enough credits');
                  },
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}
