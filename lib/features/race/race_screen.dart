import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../bridge/runtime_host.dart';
import '../../bridge/session_messages.dart';
import '../../domain/career_service.dart';
import '../../domain/lan_race/lan_lobby.dart';
import '../../ui/art.dart';
import '../../ui/kit.dart';
import 'results_view.dart';

enum _Stage { loading, driving, results, failed }

class RaceScreen extends ConsumerStatefulWidget {
  const RaceScreen({
    super.key,
    required this.mode,
    required this.cityId,
    required this.trackId,
    this.raceId,
    this.timeOfDay,
    this.lanUrl,
    this.lanPlayerId,
    this.lanPeers,
  });

  final String mode;
  final String cityId;
  final String trackId;
  final String? raceId;
  final String? timeOfDay;
  final String? lanUrl;
  final String? lanPlayerId;
  final List<LanPlayer>? lanPeers;

  @override
  ConsumerState<RaceScreen> createState() => _RaceScreenState();
}

class _RaceScreenState extends ConsumerState<RaceScreen> {
  late final GameController _game = ref.read(gameProvider.notifier);
  void Function(SessionMessage)? _send;
  _Stage _stage = _Stage.loading;
  int _attempt = 0;
  String _error = '';
  double _meters = 0;
  Map<String, dynamic> _result = const {};
  RewardOutcome? _outcome;
  int _earned = 0;
  int _earnedRep = 0;
  String? _oldRank;
  num? _oldBest;

  @override
  void initState() {
    super.initState();
    _game;
  }

  @override
  void dispose() {
    final meters = _meters;
    final game = _game;
    // Saving updates other screens, which must wait until this one has gone.
    if (widget.mode == 'freedrive' && meters > 0) Future.microtask(() => game.addFreeDrive(meters));
    super.dispose();
  }

  LaunchRequest _request() {
    final game = ref.read(gameProvider);
    final save = game.save!;
    final s = save.settings;
    final look = {...save.lookFor(save.activeCarId)};
    if ((look['paint'] ?? '').isEmpty) look['paint'] = game.catalog!.defaultPaint(game.catalog!.car(save.activeCarId));
    double number(String key, double fallback) => (s[key] as num?)?.toDouble() ?? fallback;
    return LaunchRequest(
      sessionId: 's-${DateTime.now().millisecondsSinceEpoch}',
      mode: widget.mode,
      cityId: widget.cityId,
      trackId: widget.trackId,
      raceId: widget.raceId,
      carId: save.activeCarId,
      upgrades: save.upgradesFor(save.activeCarId),
      customization: look,
      graphicsPreset: '${s['graphicsPreset'] ?? 'high'}',
      handlingPreset: '${s['handlingPreset'] ?? 'balanced'}',
      transmission: '${s['transmission'] ?? 'auto'}',
      camera: s['camera'] == 'cinematic' ? 'chase' : '${s['camera'] ?? 'chase'}',
      controls: {
        'scheme': s['controlScheme'] ?? 'buttons',
        'layout': s['controlLayout'] ?? 'standard',
        'size': s['controlSize'] ?? 'normal',
        'height': s['controlHeight'] ?? 'normal',
        'sensitivity': number('sensitivity', 1),
        'deadZone': number('deadZone', 0.08),
      },
      masterVolume: number('masterVolume', 0.7),
      musicVolume: number('musicVolume', 0.35),
      timeOfDay: widget.timeOfDay ?? '${s['timeOfDay'] ?? 'day'}',
      dayNightCycle: s['dayNightCycle'] != false,
      motionBlur: s['motionBlur'] != false,
      units: '${s['units'] ?? 'kmh'}',
      hudScale: number('hudScale', 1),
      cameraDistance: number('cameraDistance', 1),
      collected: List.of(save.collectibles),
      lan: widget.lanUrl == null
          ? null
          : {
              'url': widget.lanUrl,
              'playerId': widget.lanPlayerId,
              'peers': (widget.lanPeers ?? []).map((p) => p.toJson()).toList(),
            },
    );
  }

  Future<void> _onMessage(SessionMessage msg) async {
    if (!mounted) return;
    switch (msg.type) {
      case 'session.loaded':
        setState(() => _stage = _Stage.driving);
      case 'session.error':
        setState(() {
          _error = '${msg.payload['detail'] ?? msg.payload['reason'] ?? 'Unknown error'}';
          _stage = _Stage.failed;
        });
      case 'session.telemetry':
        _meters = (msg.payload['distance'] as num?)?.toDouble() ?? _meters;
      case 'session.quit':
        Navigator.of(context).pop();
      case 'session.token':
        final messages = await _game.collectToken('${msg.payload['id']}');
        if (mounted && messages.isNotEmpty) notify(context, messages.join('  ·  '));
      case 'session.raceCompleted' || 'session.raceFailed':
        await _finish(msg.payload);
    }
  }

  Future<void> _finish(Map<String, dynamic> result) async {
    if (_result['resultId'] != null && _result['resultId'] == result['resultId']) return;
    _result = result;
    final save = ref.read(gameProvider).save!;
    final (oldCredits, oldRep) = (save.credits, save.reputation);
    _oldRank = save.rankId;
    _oldBest = save.raceRecords[widget.raceId]?['bestTimeMs'] as num?;
    // Rewards are saved at once; the results wait for the finish shot.
    _outcome = widget.mode == 'race' ? await _game.applyResult(result) : null;
    // Missions, medals and cups pay on top of the purse, so show what actually arrived.
    _earned = save.credits - oldCredits;
    _earnedRep = save.reputation - oldRep;
    await Future<void>.delayed(const Duration(milliseconds: 2600));
    if (mounted) setState(() => _stage = _Stage.results);
  }

  void _again() => setState(() {
        _attempt++;
        _send = null;
        _result = const {};
        _outcome = null;
        _stage = _Stage.loading;
      });

  @override
  Widget build(BuildContext context) {
    final running = _stage == _Stage.loading || _stage == _Stage.driving;
    return PopScope(
      // While driving, the back gesture pauses instead of throwing the race away.
      canPop: _stage != _Stage.driving,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) _send?.call(SessionMessage(type: 'session.pause', payload: const {}));
      },
      child: Scaffold(
        body: Stack(
          fit: StackFit.expand,
          children: [
            // Leaving the runtime mounted only while it is needed frees the GPU for the results.
            if (running)
              RuntimeHost(
                key: ValueKey(_attempt),
                onMessage: _onMessage,
                onReady: (send) {
                  if (_send != null) return;
                  _send = send;
                  send(SessionMessage(type: 'session.launch', payload: _request().toPayload()));
                },
              ),
            if (running)
              IgnorePointer(
                child: AnimatedOpacity(
                  opacity: _stage == _Stage.loading ? 1 : 0,
                  duration: const Duration(milliseconds: 300),
                  child: _Loading(cityId: widget.cityId, title: _title()),
                ),
              ),
            if (_stage == _Stage.results)
              ResultsView(
                cityId: widget.cityId,
                title: _title(),
                result: _result,
                outcome: _outcome,
                credits: _earned,
                reputation: _earnedRep,
                oldRank: _oldRank,
                oldBestMs: _oldBest,
                onAgain: widget.mode == 'race' ? _again : null,
              ),
            if (_stage == _Stage.failed)
              Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text('The race could not start', style: context.rush.display),
                      const SizedBox(height: 8),
                      Text(_error, style: context.rush.small, maxLines: 4, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center),
                      const SizedBox(height: 18),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          RushButton('Go back', quiet: true, onPressed: () => Navigator.pop(context)),
                          const SizedBox(width: 12),
                          RushButton('Try again', onPressed: _again),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  String _title() {
    final catalog = ref.read(gameProvider).catalog!;
    return widget.raceId == null ? catalog.track(widget.trackId).name : catalog.race(widget.raceId!).name;
  }
}

class _Loading extends StatelessWidget {
  const _Loading({required this.cityId, required this.title});
  final String cityId;
  final String title;

  static const _tips = [
    'Brake before the bend, not in it. The car turns better with its weight settled.',
    'Nitro refills by itself, so use it early and use it often.',
    'Off-road cars lose little speed on sand and snow. Street cars lose a lot.',
    'In drift events, hitting a wall loses the combo you are building.',
    'Tyres help everywhere. They are a good first upgrade.',
  ];

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: context.rush.bg,
      child: Stack(
        fit: StackFit.expand,
        children: [
          CityBackdrop(cityId, strength: 0.8),
          SafeArea(
            minimum: const EdgeInsets.all(28),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.end,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: context.rush.display.copyWith(fontSize: 42)),
                const SizedBox(height: 8),
                Text(_tips[title.length % _tips.length], style: context.rush.body),
                const SizedBox(height: 16),
                const LinearProgressIndicator(minHeight: 3),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
