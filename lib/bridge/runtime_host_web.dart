import 'dart:js_interop';
import 'dart:ui_web' as ui_web;

import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import 'session_messages.dart';

class RuntimeHost extends StatefulWidget {
  const RuntimeHost({super.key, required this.onMessage, required this.onReady});
  final void Function(SessionMessage message) onMessage;
  final void Function(void Function(SessionMessage message) send) onReady;

  @override
  State<RuntimeHost> createState() => _RuntimeHostState();
}

class _RuntimeHostState extends State<RuntimeHost> {
  static int _seq = 0;
  late final String _viewType;

  @override
  void initState() {
    super.initState();
    _viewType = 'street-rush-runtime-${_seq++}';
    ui_web.platformViewRegistry.registerViewFactory(_viewType, (int id) {
      final iframe = web.HTMLIFrameElement()
        ..src = 'assets/assets/runtime/index.html'
        ..style.border = 'none'
        ..style.width = '100%'
        ..style.height = '100%'
        ..allow = 'autoplay; fullscreen';
      web.window.addEventListener(
        'message',
        (web.Event event) {
          final message = event as web.MessageEvent;
          final parsed = SessionMessage.parse(message.data.dartify());
          if (parsed != null) widget.onMessage(parsed);
        }.toJS,
      );
      iframe.addEventListener(
        'load',
        (web.Event _) {
          widget.onReady((msg) {
            iframe.contentWindow?.postMessage(msg.toJson().jsify(), '*'.toJS);
          });
        }.toJS,
      );
      return iframe;
    });
  }

  @override
  Widget build(BuildContext context) {
    return HtmlElementView(viewType: _viewType);
  }
}
