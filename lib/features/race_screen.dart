import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app_state.dart';
import '../bridge/runtime_host.dart';
import '../bridge/session_messages.dart';
import '../core/theme.dart';
import '../domain/career_service.dart';
import '../domain/lan_race/lan_lobby.dart';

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
  void Function(SessionMessage message)? _send;
  String _status = 'Booting runtime…';
  bool _launched = false;
  RewardOutcome? _outcome;
  Map<String, dynamic>? _result;

  LaunchRequest _request() {
    final game = ref.read(gameProvider);
    final save = game.save!;
    final settings = save.settings;
    return LaunchRequest(
      sessionId: 's-${DateTime.now().millisecondsSinceEpoch}',
      mode: widget.mode,
      cityId: widget.cityId,
      trackId: widget.trackId,
      raceId: widget.raceId,
      carId: save.activeCarId,
      upgrades: save.upgradesFor(save.activeCarId),
      customization: save.lookFor(save.activeCarId),
      graphicsPreset: '${settings['graphicsPreset'] ?? 'high'}',
      handlingPreset: '${settings['handlingPreset'] ?? 'balanced'}',
      transmission: '${settings['transmission'] ?? 'auto'}',
      camera: '${settings['camera'] ?? 'chase'}',
      controls: {
        'scheme': settings['controlScheme'] ?? 'buttons',
        'layout': settings['controlLayout'] ?? 'standard',
        'size': settings['controlSize'] ?? 'normal',
        'height': settings['controlHeight'] ?? 'normal',
        'sensitivity': settings['sensitivity'] ?? 1.0,
        'deadZone': settings['deadZone'] ?? 0.08,
      },
      masterVolume: (settings['masterVolume'] as num?)?.toDouble() ?? 0.7,
      musicVolume: (settings['musicVolume'] as num?)?.toDouble() ?? 0.35,
      timeOfDay: widget.timeOfDay ?? '${settings['timeOfDay'] ?? 'day'}',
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
    if (msg.type == 'session.ready' || msg.type == 'session.loaded') {
      setState(() => _status = msg.type == 'session.loaded' ? 'Grid ready' : 'Runtime ready');
    }
    if (msg.type == 'session.started') {
      setState(() => _status = '');
    }
    if (msg.type == 'session.raceCompleted' || msg.type == 'session.raceFailed') {
      if (widget.mode == 'freedrive' || widget.mode == 'showroom' || widget.mode == 'lan') {
        setState(() => _result = msg.payload);
        return;
      }
      final outcome = await ref.read(gameProvider.notifier).applyResult(msg.payload);
      setState(() {
        _result = msg.payload;
        _outcome = outcome;
      });
    }
  }

  void _tryLaunch() {
    if (_launched || _send == null) return;
    _launched = true;
    _send!(SessionMessage(type: widget.mode == 'showroom' ? 'session.showroom' : 'session.launch', payload: _request().toPayload()));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        children: [
          RuntimeHost(
            onMessage: _onMessage,
            onReady: (send) {
              _send = send;
              _tryLaunch();
            },
          ),
          Positioned(
            left: 12,
            top: 8,
            child: SafeArea(
              child: FilledButton.tonal(
                onPressed: () => Navigator.of(context).maybePop(),
                child: const Text('EXIT'),
              ),
            ),
          ),
          if (_result != null)
            Positioned.fill(
              child: ColoredBox(
                color: Colors.black54,
                child: Center(
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(_result!['finished'] == true ? 'RACE COMPLETE' : 'RACE OVER',
                              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: RushTheme.amber)),
                          const SizedBox(height: 8),
                          Text('P${_result!['position']}  ·  ${((_result!['timeMs'] as num?) ?? 0) / 1000}s'),
                          Text('Medal: ${_result!['medal'] ?? 'none'}'),
                          if (_outcome != null) ...[
                            Text(_outcome!.applied ? '+${_outcome!.credits} CR   +${_outcome!.reputation} REP' : _outcome!.messages.join(', ')),
                            ..._outcome!.messages.map(Text.new),
                          ],
                          const SizedBox(height: 12),
                          FilledButton(onPressed: () => Navigator.pop(context), child: const Text('CONTINUE')),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          if (_result == null)
            Positioned(
              right: 12,
              bottom: 12,
              child: Text(_status, style: const TextStyle(color: Colors.white54)),
            ),
        ],
      ),
    );
  }
}
