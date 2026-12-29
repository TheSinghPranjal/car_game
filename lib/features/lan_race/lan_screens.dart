import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app_state.dart';
import '../../data/lan_race/lan_client.dart';
import '../../data/lan_race/lan_discovery.dart';
import '../../data/lan_race/lan_host_server.dart';
import '../../data/lan_race/lan_protocol.dart';
import '../../domain/lan_race/lan_lobby.dart';
import '../../app/theme.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import '../race/race_screen.dart';

class LanHubScreen extends StatelessWidget {
  const LanHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    Widget card(IconData icon, String title, String text, String action, Widget page) => Expanded(
          child: Panel(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [Icon(icon, size: 36, color: context.rush.electric), const SizedBox(height: 10), Text(title, style: context.rush.title), const SizedBox(height: 6), Text(text, style: context.rush.body)],
                    ),
                  ),
                ),
                RushButton(action, expand: true, onPressed: () => open(context, page)),
              ],
            ),
          ),
        );
    return RushPage(
      title: 'Friends race',
      showWallet: false,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            card(Icons.wifi_tethering, 'Host', 'Turn on your hotspot, or share a Wi-Fi network. You choose the city and start the race.', 'Host a race', const LanHostScreen()),
            const SizedBox(width: 12),
            card(Icons.login, 'Join', 'Connect to your friend\'s hotspot or Wi-Fi first. Their race then shows up by itself.', 'Join a race', const LanJoinScreen()),
          ],
        ),
      ),
    );
  }
}

/// Racers in a lobby, with their cars.
class _Racers extends StatelessWidget {
  const _Racers(this.lobby, this.nameOf);
  final LanLobby lobby;
  final String Function(String carId) nameOf;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final p in lobby.players) InfoRow(title: p.name, subtitle: nameOf(p.carId), leading: SizedBox(width: 78, height: 40, child: CarArt(p.carId, stock: true))),
      ],
    );
  }
}

class LanHostScreen extends ConsumerStatefulWidget {
  const LanHostScreen({super.key});
  @override
  ConsumerState<LanHostScreen> createState() => _LanHostScreenState();
}

class _LanHostScreenState extends ConsumerState<LanHostScreen> {
  LanHostServer? _server;
  LanLobby? _lobby;
  String? _error;
  StreamSubscription<LanLobby>? _sub;

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    final game = ref.read(gameProvider);
    final save = game.save!;
    final maxPlayers = LanLobby.clampMaxPlayers((save.settings['maxLanPlayers'] as num?)?.toInt() ?? 6);
    final lobby = LanLobby(
      hostName: save.profileName.isEmpty ? 'Host' : save.profileName,
      maxPlayers: maxPlayers,
      timeOfDay: '${save.settings['timeOfDay'] ?? 'evening'}',
    );
    lobby.addPlayer(LanPlayer(id: 'host', name: lobby.hostName, carId: save.activeCarId, ready: true));
    final server = LanHostServer(lobby);
    try {
      await server.start();
      _sub = server.lobbyStream.listen((value) {
        if (mounted) setState(() => _lobby = value);
      });
      if (!mounted) {
        await server.stop();
        return;
      }
      setState(() {
        _server = server;
        _lobby = lobby;
      });
    } catch (e) {
      await server.stop();
      if (!mounted) return;
      setState(() => _error = e is UnsupportedError
          ? 'Hosting needs the Android or iOS app. Turn on a mobile hotspot, then host from that phone.'
          : 'Could not start the local race server. Check the hotspot connection and try again.');
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    _server?.stop();
    super.dispose();
  }

  Future<void> _start(LanLobby lobby) async {
    await _server?.broadcastStart();
    if (!mounted) return;
    await open<void>(
      context,
      RaceScreen(
        mode: 'lan',
        cityId: lobby.cityId,
        trackId: lobby.trackId,
        timeOfDay: lobby.timeOfDay,
        lanUrl: 'ws://127.0.0.1:${LanProtocol.wsPort}',
        lanPlayerId: 'host',
        lanPeers: List.of(lobby.players),
      ),
    );
    if (mounted) _server?.endRace();
  }

  void _change(void Function() edit) {
    setState(edit);
    _server?.updateLobby();
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(gameProvider).catalog!;
    final lobby = _lobby;
    if (lobby == null) {
      return RushPage(
        title: 'Host a race',
        showWallet: false,
        child: Center(child: _error == null ? const CircularProgressIndicator() : Text(_error!, style: context.rush.body, textAlign: TextAlign.center)),
      );
    }
    final tracks = catalog.tracks.where((t) => t.cityId == lobby.cityId).toList();
    return RushPage(
      title: 'Host a race',
      showWallet: false,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            flex: 3,
            child: ListView(
              padding: const EdgeInsets.only(bottom: 14),
              children: [
                Text('City', style: context.rush.strong),
                const SizedBox(height: 6),
                Choices<String>(
                  options: {for (final c in catalog.cities) c.id: c.name},
                  value: lobby.cityId,
                  onChanged: (v) => _change(() {
                    lobby.cityId = v;
                    lobby.trackId = catalog.tracks.firstWhere((t) => t.cityId == v).id;
                  }),
                ),
                const SizedBox(height: 14),
                Text('Track', style: context.rush.strong),
                const SizedBox(height: 6),
                Choices<String>(options: {for (final t in tracks) t.id: t.name}, value: lobby.trackId, onChanged: (v) => _change(() => lobby.trackId = v)),
                SizedBox(height: 130, child: TrackMap(catalog.track(lobby.trackId))),
                Text('Time of day', style: context.rush.strong),
                const SizedBox(height: 6),
                Choices<String>(options: timeNames, value: lobby.timeOfDay, onChanged: (v) => _change(() => lobby.timeOfDay = v)),
              ],
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            flex: 2,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${lobby.players.length} of ${lobby.maxPlayers} racers', style: context.rush.title),
                Text(
                  _server?.hostAddress == null ? 'Turn on your hotspot so friends can find you.' : 'Friends who cannot see you can type ${_server!.hostAddress}',
                  style: context.rush.small,
                ),
                const SizedBox(height: 10),
                Expanded(child: SingleChildScrollView(child: _Racers(lobby, (id) => catalog.car(id).name))),
                RushButton('Start race', large: true, expand: true, onPressed: () => _start(lobby)),
                const SizedBox(height: 14),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class LanJoinScreen extends ConsumerStatefulWidget {
  const LanJoinScreen({super.key});
  @override
  ConsumerState<LanJoinScreen> createState() => _LanJoinScreenState();
}

class _LanJoinScreenState extends ConsumerState<LanJoinScreen> {
  final _ip = TextEditingController();
  final _discovery = LanDiscovery();
  final _hosts = <String, DiscoveredHost>{};
  LanClient? _client;
  LanLobby? _lobby;
  String? _playerId;
  StreamSubscription? _hostSub;
  StreamSubscription? _lobbySub;
  StreamSubscription? _startSub;
  StreamSubscription? _endSub;
  String? _notice;
  bool _joining = false;

  @override
  void initState() {
    super.initState();
    _discovery.start();
    _hostSub = _discovery.hosts.listen((host) {
      setState(() => _hosts['${host.address}:${host.port}'] = host);
    });
  }

  @override
  void dispose() {
    _hostSub?.cancel();
    _lobbySub?.cancel();
    _startSub?.cancel();
    _endSub?.cancel();
    _discovery.stop();
    _client?.close();
    _ip.dispose();
    super.dispose();
  }

  Future<void> _join(String host, int port) async {
    final save = ref.read(gameProvider).save!;
    if (_joining || host.isEmpty) return;
    setState(() {
      _joining = true;
      _notice = null;
      _lobby = null;
    });
    // One lobby at a time.
    _lobbySub?.cancel();
    _startSub?.cancel();
    _endSub?.cancel();
    _client?.close();
    _client = null;
    final client = LanClient();
    try {
      await client.connect(host, port);
    } catch (_) {
      unawaited(client.close());
      if (!mounted) return;
      setState(() {
        _joining = false;
        _notice = 'No race found at $host. Check that both phones are on the same hotspot.';
      });
      return;
    }
    if (!mounted) {
      unawaited(client.close());
      return;
    }
    _endSub = client.endStream.listen((reason) {
      if (!mounted) return;
      setState(() {
        _lobby = null;
        _notice = switch (reason) {
          'full' => 'That lobby is full.',
          'started' => 'That race has already started. Join again when it ends.',
          _ => 'The host closed the lobby.',
        };
      });
    });
    _playerId = 'p-${DateTime.now().millisecondsSinceEpoch}';
    _lobbySub = client.lobbyStream.listen((lobby) {
      // The host greets every connection with its lobby; show it once we are in it.
      if (mounted && lobby.players.any((p) => p.id == _playerId)) setState(() => _lobby = lobby);
    });
    _startSub = client.startStream.listen((lobby) {
      if (!mounted) return;
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => RaceScreen(
            mode: 'lan',
            cityId: lobby.cityId,
            trackId: lobby.trackId,
            timeOfDay: lobby.timeOfDay,
            lanUrl: 'ws://$host:$port',
            lanPlayerId: _playerId,
            lanPeers: lobby.players,
          ),
        ),
      );
    });
    client.join(LanPlayer(id: _playerId!, name: save.profileName, carId: save.activeCarId));
    setState(() {
      _client = client;
      _joining = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(gameProvider).catalog!;
    final lobby = _lobby;
    return RushPage(
      title: 'Join a race',
      showWallet: false,
      child: lobby != null
          ? Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: Column(
                    children: [
                      Expanded(child: TrackMap(catalog.track(lobby.trackId))),
                      Text('${catalog.track(lobby.trackId).name}, ${catalog.city(lobby.cityId).name}', style: context.rush.strong),
                      Text('Waiting for ${lobby.hostName} to start', style: context.rush.small),
                      const SizedBox(height: 14),
                    ],
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(child: SingleChildScrollView(child: _Racers(lobby, (id) => catalog.car(id).name))),
              ],
            )
          : Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: ListView(
                    children: [
                      Text('Races nearby', style: context.rush.title),
                      const SizedBox(height: 8),
                      if (_hosts.isEmpty)
                        Text(
                          kIsWeb ? 'Finding races by itself needs the phone app. Type the host address instead.' : 'Looking… Make sure you are on the same hotspot or Wi-Fi as the host.',
                          style: context.rush.body,
                        ),
                      for (final h in _hosts.values)
                        InfoRow(
                          title: h.hostName,
                          subtitle: '${h.players} of ${h.maxPlayers} racers',
                          leading: Icon(Icons.wifi_tethering, color: context.rush.electric),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: _joining ? null : () => _join(h.address, h.port),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        TextField(
                          controller: _ip,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Host address', hintText: '192.168.43.1'),
                          onSubmitted: (v) => _join(v.trim(), LanProtocol.wsPort),
                        ),
                        const SizedBox(height: 12),
                        RushButton(_joining ? 'Joining…' : 'Join', onPressed: _joining ? null : () => _join(_ip.text.trim(), LanProtocol.wsPort)),
                        if (_notice != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_notice!, style: context.rush.body.copyWith(color: context.rush.amber))),
                      ],
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
