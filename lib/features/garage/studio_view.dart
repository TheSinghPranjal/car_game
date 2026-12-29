import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../bridge/runtime_host.dart';
import '../../bridge/session_messages.dart';
import '../../ui/art.dart';

/// Live 3D car on a turntable. Drag to turn, pinch to zoom. Shows the still picture until it is ready.
class StudioView extends StatefulWidget {
  const StudioView({super.key, required this.carId, required this.look});
  final String carId;
  final Map<String, String> look;

  @override
  State<StudioView> createState() => _StudioViewState();
}

class _StudioViewState extends State<StudioView> {
  void Function(SessionMessage)? _send;
  bool _loaded = false;
  bool _failed = false;

  Map<String, dynamic> get _payload => {
        'sessionId': 'studio',
        'mode': 'showroom',
        'carId': widget.carId,
        'customization': widget.look,
      };

  @override
  void didUpdateWidget(StudioView old) {
    super.didUpdateWidget(old);
    if (_loaded && (old.carId != widget.carId || '${old.look}' != '${widget.look}')) {
      _send?.call(SessionMessage(type: 'session.setLook', payload: _payload));
    }
  }

  void _onMessage(SessionMessage message) {
    if (!mounted) return;
    if (message.type == 'session.loaded') {
      setState(() => _loaded = true);
      // The choice may have moved on while the room was loading.
      _send?.call(SessionMessage(type: 'session.setLook', payload: _payload));
    }
    if (message.type == 'session.error') setState(() => _failed = true);
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(Rush.radius),
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (!_failed)
            RuntimeHost(
              onMessage: _onMessage,
              onReady: (send) {
                _send = send;
                send(SessionMessage(type: 'session.showroom', payload: _payload));
              },
            ),
          IgnorePointer(
            child: AnimatedOpacity(
              opacity: _loaded ? 0 : 1,
              duration: const Duration(milliseconds: 250),
              child: ColoredBox(color: context.rush.bg, child: Padding(padding: const EdgeInsets.all(12), child: Center(child: CarArt(widget.carId, paint: widget.look['paint'])))),
            ),
          ),
        ],
      ),
    );
  }
}
