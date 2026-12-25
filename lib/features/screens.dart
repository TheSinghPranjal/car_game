import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app_state.dart';
import '../core/theme.dart';
import '../domain/upgrade_math.dart';
import 'lan_race/lan_screens.dart';
import 'race_screen.dart';

class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});
  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  bool _alive = true;

  @override
  void initState() {
    super.initState();
    Future<void>.delayed(const Duration(milliseconds: 1400), _go);
  }

  @override
  void dispose() {
    _alive = false;
    super.dispose();
  }

  void _go() {
    if (!_alive || !mounted) return;
    final game = ref.read(gameProvider);
    if (game.loading) {
      Future<void>.delayed(const Duration(milliseconds: 200), _go);
      return;
    }
    final save = game.save;
    final next = (save == null || save.profileName.isEmpty) ? const ProfileScreen() : const MainMenuScreen();
    Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => next));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        width: double.infinity,
        decoration: const BoxDecoration(
          gradient: LinearGradient(colors: [Color(0xFF070B10), Color(0xFF132033)], begin: Alignment.topCenter, end: Alignment.bottomCenter),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Image.asset('assets/branding/lazy_bear_club.png', width: 96, height: 96, errorBuilder: (_, _, _) {
              return const Icon(Icons.sports_motorsports, size: 84, color: RushTheme.electric);
            }),
            const SizedBox(height: 18),
            const Text('STREET RUSH 3D', style: TextStyle(fontSize: 34, fontWeight: FontWeight.w900, letterSpacing: 1.4)),
            const SizedBox(height: 8),
            const Text('by "The Lazy Bear Club"', style: TextStyle(color: RushTheme.amber, fontSize: 16)),
          ],
        ),
      ),
    );
  }
}

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});
  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  final _name = TextEditingController(text: 'Rookie');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Create Profile')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Your street name'),
            TextField(controller: _name),
            const SizedBox(height: 16),
            const Text('Starter car: City Hatch'),
            const Spacer(),
            FilledButton(
              onPressed: () async {
                await ref.read(gameProvider.notifier).createProfile(_name.text);
                if (context.mounted) {
                  Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => const MainMenuScreen()));
                }
              },
              child: const Text('START CAREER'),
            ),
          ],
        ),
      ),
    );
  }
}

class MainMenuScreen extends ConsumerWidget {
  const MainMenuScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save;
    final catalog = game.catalog;
    if (save == null || catalog == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final rank = catalog.rank(save.rankId);
    return Scaffold(
      appBar: AppBar(title: const Text('STREET RUSH 3D')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: ListTile(
              title: Text(save.profileName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 22)),
              subtitle: Text('${rank.name}  ·  ${save.credits} CR  ·  ${save.reputation} REP'),
              trailing: const Icon(Icons.flag, color: RushTheme.amber),
            ),
          ),
          _nav(context, 'Friends Race', const LanHubScreen()),
          _nav(context, 'Career Dashboard', const DashboardScreen()),
          _nav(context, 'World / Cities', const WorldScreen()),
          _nav(context, 'Races', const RaceSelectScreen()),
          _nav(context, 'Championships', const ChampionshipScreen()),
          _nav(context, 'Missions', const MissionScreen()),
          _nav(context, 'Garage', const GarageScreen()),
          _nav(context, 'Profile & Ranks', const RankScreen()),
          _nav(context, 'Settings', const SettingsScreen()),
          _nav(context, 'Save Management', const SaveScreen()),
        ],
      ),
    );
  }

  Widget _nav(BuildContext context, String label, Widget page) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: FilledButton(
        onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => page)),
        child: Align(alignment: Alignment.centerLeft, child: Text(label)),
      ),
    );
  }
}

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final next = catalog.races.firstWhere(
      (r) => catalog.rankAtLeast(save.rankId, r.requiredRank) && save.unlockedCityIds.contains(r.cityId),
      orElse: () => catalog.races.first,
    );
    return Scaffold(
      appBar: AppBar(title: const Text('Career')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Next event: ${next.name}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
          Text('${catalog.city(next.cityId).name} · ${next.mode} · purse ${next.purse}'),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => RaceScreen(mode: 'race', cityId: next.cityId, trackId: next.trackId, raceId: next.id),
              ),
            ),
            child: const Text('ENTER NEXT RACE'),
          ),
          const SizedBox(height: 16),
          Text('Active car: ${catalog.car(save.activeCarId).name}'),
          Text('Wins: ${save.wins}'),
        ],
      ),
    );
  }
}

class WorldScreen extends ConsumerWidget {
  const WorldScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    return Scaffold(
      appBar: AppBar(title: const Text('World')),
      body: ListView(
        children: catalog.cities.map((city) {
          final open = save.unlockedCityIds.contains(city.id);
          return Card(
            child: ListTile(
              title: Text(city.name),
              subtitle: Text(open ? city.tagline : 'Unlocks at ${catalog.rank(city.unlockRank).name}'),
              trailing: open ? const Icon(Icons.lock_open) : const Icon(Icons.lock),
              onTap: !open
                  ? null
                  : () {
                      final tracks = catalog.tracks.where((t) => t.cityId == city.id).toList();
                      showModalBottomSheet<void>(
                        context: context,
                        builder: (sheetContext) => ListView(
                          children: [
                            ListTile(title: Text('${city.name} maps'), subtitle: const Text('Choose a street layout to free drive')),
                            ...tracks.map(
                              (track) => ListTile(
                                title: Text(track.name),
                                subtitle: Text(track.kind),
                                onTap: () {
                                  Navigator.pop(sheetContext);
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute(builder: (_) => RaceScreen(mode: 'freedrive', cityId: city.id, trackId: track.id)),
                                  );
                                },
                              ),
                            ),
                          ],
                        ),
                      );
                    },
            ),
          );
        }).toList(),
      ),
    );
  }
}

class RaceSelectScreen extends ConsumerWidget {
  const RaceSelectScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final races = catalog.races.where((r) => save.unlockedCityIds.contains(r.cityId)).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Races')),
      body: ListView.builder(
        itemCount: races.length,
        itemBuilder: (_, i) {
          final race = races[i];
          final locked = !catalog.rankAtLeast(save.rankId, race.requiredRank);
          return ListTile(
            title: Text(race.name),
            subtitle: Text('${catalog.city(race.cityId).name} · ${race.mode} · ${race.purse} CR'),
            trailing: locked ? const Icon(Icons.lock) : const Icon(Icons.chevron_right),
            onTap: locked
                ? null
                : () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => RaceScreen(mode: 'race', cityId: race.cityId, trackId: race.trackId, raceId: race.id),
                      ),
                    ),
          );
        },
      ),
    );
  }
}

class ChampionshipScreen extends ConsumerWidget {
  const ChampionshipScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final catalog = game.catalog!;
    final save = game.save!;
    return Scaffold(
      appBar: AppBar(title: const Text('Championships')),
      body: ListView(
        children: catalog.championships.map((c) {
          final locked = !catalog.rankAtLeast(save.rankId, c.requiredRank);
          final state = save.championships[c.id] as Map?;
          return ListTile(
            title: Text(c.name),
            subtitle: Text(locked ? 'Locked' : 'Points ${state?['points'] ?? 0} · reward ${c.rewardCredits} CR'),
          );
        }).toList(),
      ),
    );
  }
}

class MissionScreen extends ConsumerWidget {
  const MissionScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final catalog = game.catalog!;
    final save = game.save!;
    return Scaffold(
      appBar: AppBar(title: const Text('Missions')),
      body: ListView(
        children: [
          const ListTile(title: Text('Career missions')),
          ...catalog.missions.map((m) => ListTile(
                title: Text(m.name),
                subtitle: Text(m.desc),
                trailing: Icon(save.missions[m.id] == true ? Icons.check_circle : Icons.radio_button_unchecked),
              )),
          const ListTile(title: Text('Daily')),
          ...catalog.dailies.map((m) => ListTile(title: Text(m.name), subtitle: Text(m.desc))),
        ],
      ),
    );
  }
}

class GarageScreen extends ConsumerWidget {
  const GarageScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final catalog = game.catalog!;
    final save = game.save!;
    return Scaffold(
      appBar: AppBar(title: const Text('Garage')),
      body: ListView(
        children: [
          ListTile(
            title: const Text('Showroom'),
            subtitle: Text(catalog.car(save.activeCarId).name),
            onTap: () {
              final track = catalog.tracks.first;
              Navigator.push(context, MaterialPageRoute(builder: (_) => RaceScreen(mode: 'showroom', cityId: 'neon_bay', trackId: track.id)));
            },
          ),
          ListTile(title: const Text('Upgrades'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const UpgradeScreen()))),
          ListTile(
            title: const Text('Customization'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const CustomizeScreen())),
          ),
          const Divider(),
          ...catalog.cars.map((car) {
            final owned = save.ownedCarIds.contains(car.id);
            final stats = applyUpgrades(
              base: car.stats,
              levels: save.upgradesFor(car.id),
              categories: catalog.upgrades,
              customization: save.lookFor(car.id),
              customTable: catalog.customization,
            );
            return Card(
              child: ListTile(
                title: Text('${car.name}  ·  ${car.category}'),
                subtitle: Text(
                  owned
                      ? 'HP ${stats.powerHp.toStringAsFixed(0)}  Grip ${stats.grip.toStringAsFixed(2)}  Mass ${stats.massKg.toStringAsFixed(0)}'
                      : 'Locked · ${car.price} CR · ${catalog.rank(car.requiredRank).name}',
                ),
                trailing: owned
                    ? (save.activeCarId == car.id ? const Text('ACTIVE') : const Text('SELECT'))
                    : Text('${car.price}'),
                onTap: () async {
                  if (owned) {
                    await ref.read(gameProvider.notifier).selectCar(car.id);
                  } else {
                    final ok = await ref.read(gameProvider.notifier).buyCar(car.id);
                    if (!ok && context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Cannot buy this car yet')));
                    }
                  }
                },
              ),
            );
          }),
        ],
      ),
    );
  }
}

class UpgradeScreen extends ConsumerWidget {
  const UpgradeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final levels = save.upgradesFor(save.activeCarId);
    return Scaffold(
      appBar: AppBar(title: Text('Upgrades · ${catalog.car(save.activeCarId).name}')),
      body: ListView(
        children: catalog.upgrades.map((cat) {
          final lv = levels[cat.id] ?? 0;
          final cost = lv >= cat.maxLevel ? 0 : cat.costForLevel(lv + 1);
          return ListTile(
            title: Text('${cat.name}  Lv $lv/${cat.maxLevel}'),
            subtitle: Text(lv >= cat.maxLevel ? 'MAX' : 'Next: $cost CR'),
            trailing: FilledButton(
              onPressed: lv >= cat.maxLevel
                  ? null
                  : () async {
                      final ok = await ref.read(gameProvider.notifier).buyUpgrade(cat.id);
                      if (!ok && context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Not enough credits')));
                      }
                    },
              child: const Text('BUY'),
            ),
          );
        }).toList(),
      ),
    );
  }
}

class CustomizeScreen extends ConsumerWidget {
  const CustomizeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final save = game.save!;
    final catalog = game.catalog!;
    final look = save.lookFor(save.activeCarId);
    final paints = (catalog.customization['paints'] as List).cast<String>();
    return Scaffold(
      appBar: AppBar(title: const Text('Customization')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('Paint'),
          Wrap(
            spacing: 8,
            children: paints
                .map(
                  (p) => GestureDetector(
                    onTap: () => ref.read(gameProvider.notifier).setCustomization('paint', p),
                    child: CircleAvatar(backgroundColor: _parse(p), child: look['paint'] == p ? const Icon(Icons.check, size: 16) : null),
                  ),
                )
                .toList(),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: look['spoiler'] ?? 'none',
            items: ((catalog.customization['spoilers'] as List).map((e) => e['id'] as String))
                .map((id) => DropdownMenuItem(value: id, child: Text('Spoiler: $id')))
                .toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).setCustomization('spoiler', v ?? 'none'),
          ),
          DropdownButtonFormField<String>(
            initialValue: look['kit'] ?? 'stock',
            items: ((catalog.customization['kits'] as List).map((e) => e['id'] as String))
                .map((id) => DropdownMenuItem(value: id, child: Text('Kit: $id')))
                .toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).setCustomization('kit', v ?? 'stock'),
          ),
          DropdownButtonFormField<String>(
            initialValue: look['neon'] ?? '#000000',
            items: ((catalog.customization['neon'] as List).cast<String>())
                .map((id) => DropdownMenuItem(value: id, child: Text('Neon $id')))
                .toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).setCustomization('neon', v ?? '#000000'),
          ),
        ],
      ),
    );
  }

  Color _parse(String hex) {
    final v = hex.replaceAll('#', '');
    return Color(int.parse('FF$v', radix: 16));
  }
}

class RankScreen extends ConsumerWidget {
  const RankScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    final catalog = game.catalog!;
    final save = game.save!;
    return Scaffold(
      appBar: AppBar(title: const Text('Ranks & Achievements')),
      body: ListView(
        children: [
          ...catalog.ranks.map((r) => ListTile(
                title: Text(r.name),
                subtitle: Text('${r.reputation} REP'),
                trailing: save.rankId == r.id ? const Text('CURRENT') : null,
              )),
          const Divider(),
          ...catalog.achievements.map((a) => ListTile(
                title: Text(a.name),
                subtitle: Text(a.desc),
                trailing: Icon(save.achievements.contains(a.id) ? Icons.emoji_events : Icons.lock_outline),
              )),
        ],
      ),
    );
  }
}

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final save = ref.watch(gameProvider).save;
    if (save == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final s = save.settings;
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          DropdownButtonFormField<String>(
            initialValue: '${s['graphicsPreset']}',
            decoration: const InputDecoration(labelText: 'Graphics'),
            items: ['low', 'medium', 'high', 'ultra'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'graphicsPreset': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['handlingPreset']}',
            decoration: const InputDecoration(labelText: 'Handling'),
            items: ['beginner', 'balanced', 'sport', 'drift', 'offroad', 'professional']
                .map((e) => DropdownMenuItem(value: e, child: Text(e)))
                .toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'handlingPreset': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['controlScheme']}',
            decoration: const InputDecoration(labelText: 'Controls'),
            items: ['buttons', 'wheel', 'tilt'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'controlScheme': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['controlLayout'] ?? 'standard'}',
            decoration: const InputDecoration(labelText: 'Control placement'),
            items: const [
              DropdownMenuItem(value: 'standard', child: Text('Steer left, pedals right')),
              DropdownMenuItem(value: 'mirrored', child: Text('Steer right, pedals left')),
            ],
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'controlLayout': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['controlSize'] ?? 'normal'}',
            decoration: const InputDecoration(labelText: 'Control size'),
            items: ['compact', 'normal', 'large'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'controlSize': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['controlHeight'] ?? 'normal'}',
            decoration: const InputDecoration(labelText: 'Control height'),
            items: const [
              DropdownMenuItem(value: 'low', child: Text('Low')),
              DropdownMenuItem(value: 'normal', child: Text('Normal')),
              DropdownMenuItem(value: 'high', child: Text('High')),
            ],
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'controlHeight': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['camera']}',
            decoration: const InputDecoration(labelText: 'Camera'),
            items: ['chase', 'hood', 'cockpit', 'cinematic'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'camera': v}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['timeOfDay'] ?? 'day'}',
            decoration: const InputDecoration(labelText: 'Time of day'),
            items: ['day', 'noon', 'evening', 'night'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'timeOfDay': v}),
          ),
          DropdownButtonFormField<int>(
            initialValue: ((s['maxLanPlayers'] as num?)?.toInt() ?? 6).clamp(6, 10),
            decoration: const InputDecoration(labelText: 'Friends race max players'),
            items: [6, 7, 8, 9, 10].map((e) => DropdownMenuItem(value: e, child: Text('$e'))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'maxLanPlayers': v ?? 6}),
          ),
          DropdownButtonFormField<String>(
            initialValue: '${s['transmission']}',
            decoration: const InputDecoration(labelText: 'Transmission'),
            items: ['auto', 'manual'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'transmission': v}),
          ),
        ],
      ),
    );
  }
}

class SaveScreen extends ConsumerWidget {
  const SaveScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final save = ref.watch(gameProvider).save!;
    return Scaffold(
      appBar: AppBar(title: const Text('Save Management')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Version ${save.version}'),
            Text('Profile ${save.profileName}'),
            if (save.recovered) const Text('Recovered from backup or reset after corruption.', style: TextStyle(color: RushTheme.amber)),
            const Spacer(),
            FilledButton(
              onPressed: () async {
                await ref.read(gameProvider.notifier).resetCareer();
                if (context.mounted) {
                  Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const ProfileScreen()), (_) => false);
                }
              },
              child: const Text('RESET CAREER'),
            ),
          ],
        ),
      ),
    );
  }
}
