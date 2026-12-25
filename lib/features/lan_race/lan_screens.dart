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
import '../race_screen.dart';

class LanHubScreen extends StatelessWidget {
  const LanHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Friends Race')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            'This lobby is separate from career. Turn on a mobile hotspot, let friends join that hotspot, then host or join here. Same maps and graphics as the main game.',
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LanHostScreen())),
            child: const Text('HOST RACE'),
          ),
          const SizedBox(height: 10),
          FilledButton(
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LanJoinScreen())),
            child: const Text('JOIN FRIEND'),
          ),
        ],
      ),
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
      setState(() {
        _server = server;
        _lobby = lobby;
      });
    } catch (e) {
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

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(gameProvider).catalog!;
    final lobby = _lobby;
    return Scaffold(
      appBar: AppBar(title: const Text('Host Friends Race')),
      body: lobby == null
          ? Center(
              child: _error == null
                  ? const CircularProgressIndicator()
                  : Padding(padding: const EdgeInsets.all(24), child: Text(_error!, textAlign: TextAlign.center)),
            )
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text('Hotspot host: ${_server?.hostAddress ?? 'enable hotspot, then share this phone IP'}'),
                Text('Port ${LanProtocol.wsPort}  ·  ${lobby.players.length}/${lobby.maxPlayers} racers'),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: lobby.cityId,
                  decoration: const InputDecoration(labelText: 'City'),
                  items: catalog.cities.map((c) => DropdownMenuItem(value: c.id, child: Text(c.name))).toList(),
                  onChanged: (v) {
                    if (v == null) return;
                    lobby.cityId = v;
                    lobby.trackId = catalog.tracks.firstWhere((t) => t.cityId == v).id;
                    _server?.updateLobby();
                    setState(() {});
                  },
                ),
                DropdownButtonFormField<String>(
                  key: ValueKey('${lobby.cityId}-${lobby.trackId}'),
                  initialValue: lobby.trackId,
                  decoration: const InputDecoration(labelText: 'Map'),
                  items: catalog.tracks
                      .where((t) => t.cityId == lobby.cityId)
                      .map((t) => DropdownMenuItem(value: t.id, child: Text(t.name)))
                      .toList(),
                  onChanged: (v) {
                    if (v == null) return;
                    lobby.trackId = v;
                    _server?.updateLobby();
                    setState(() {});
                  },
                ),
                DropdownButtonFormField<String>(
                  initialValue: lobby.timeOfDay,
                  decoration: const InputDecoration(labelText: 'Time of day'),
                  items: ['day', 'noon', 'evening', 'night'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
                  onChanged: (v) {
                    lobby.timeOfDay = v ?? 'evening';
                    _server?.updateLobby();
                    setState(() {});
                  },
                ),
                const SizedBox(height: 8),
                ...lobby.players.map((p) => ListTile(title: Text(p.name), subtitle: Text(p.carId))),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () async {
                    await _server?.broadcastStart();
                    if (!context.mounted) return;
                    final host = _server?.hostAddress ?? '127.0.0.1';
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => RaceScreen(
                          mode: 'lan',
                          cityId: lobby.cityId,
                          trackId: lobby.trackId,
                          timeOfDay: lobby.timeOfDay,
                          lanUrl: 'ws://$host:${LanProtocol.wsPort}',
                          lanPlayerId: 'host',
                          lanPeers: lobby.players,
                        ),
                      ),
                    );
                  },
                  child: const Text('START RACE'),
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
    _discovery.stop();
    _client?.close();
    _ip.dispose();
    super.dispose();
  }

  Future<void> _join(String host, int port) async {
    final save = ref.read(gameProvider).save!;
    final client = LanClient();
    await client.connect(host, port);
    _playerId = 'p-${DateTime.now().millisecondsSinceEpoch}';
    client.join(LanPlayer(id: _playerId!, name: save.profileName, carId: save.activeCarId));
    _lobbySub = client.lobbyStream.listen((lobby) => setState(() => _lobby = lobby));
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
    setState(() => _client = client);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Join Friends Race')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('Connect this phone to the host hotspot, then join a discovered host or type the host IP.'),
          if (kIsWeb) const Text('LAN hosting and discovery need the mobile app. You can still type a host IP if a server is reachable.'),
          TextField(controller: _ip, decoration: const InputDecoration(labelText: 'Host IP')),
          FilledButton(
            onPressed: () => _join(_ip.text.trim(), LanProtocol.wsPort),
            child: const Text('JOIN IP'),
          ),
          const SizedBox(height: 12),
          ..._hosts.values.map(
            (h) => ListTile(
              title: Text(h.hostName),
              subtitle: Text('${h.address}  ${h.players}/${h.maxPlayers}'),
              onTap: () => _join(h.address, h.port),
            ),
          ),
          if (_lobby != null) Text('Lobby: ${_lobby!.players.length}/${_lobby!.maxPlayers} · ${_lobby!.cityId}'),
        ],
      ),
    );
  }
}
