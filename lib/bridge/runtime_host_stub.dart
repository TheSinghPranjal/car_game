import 'package:material_ui/material_ui.dart';

import 'session_messages.dart';

class RuntimeHost extends StatelessWidget {
  const RuntimeHost({super.key, required this.onMessage, required this.onReady});
  final void Function(SessionMessage message) onMessage;
  final void Function(void Function(SessionMessage message) send) onReady;

  @override
  Widget build(BuildContext context) {
    return const ColoredBox(
      color: Colors.black,
      child: Center(child: Text('Runtime unavailable on this platform')),
    );
  }
}
