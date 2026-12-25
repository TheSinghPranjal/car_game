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
  late final JSFunction _listener;
  web.HTMLIFrameElement? _iframe;

  @override
  void initState() {
    super.initState();
    _viewType = 'street-rush-runtime-${_seq++}';
    _listener = ((web.Event event) {
      final message = event as web.MessageEvent;
      // Only this screen's runtime may report results.
      if (!mounted || _iframe == null || message.source != _iframe!.contentWindow) return;
      final parsed = SessionMessage.parse(message.data.dartify());
      if (parsed == null) return;
      if (parsed.type == 'session.ready') {
        _iframe!.focus();
        widget.onReady(_send);
      }
      widget.onMessage(parsed);
    }).toJS;
    web.window.addEventListener('message', _listener);
    ui_web.platformViewRegistry.registerViewFactory(_viewType, (int id) {
      final iframe = web.HTMLIFrameElement()
        ..src = 'assets/assets/runtime/index.html'
        ..style.border = 'none'
        ..style.width = '100%'
        ..style.height = '100%'
        ..allow = 'autoplay; fullscreen; accelerometer; gyroscope';
      _iframe = iframe;
      return iframe;
    });
  }

  void _send(SessionMessage message) {
    _iframe?.contentWindow?.postMessage(message.toJson().jsify(), web.window.location.origin.toJS);
  }

  @override
  void dispose() {
    web.window.removeEventListener('message', _listener);
    // Unload the page so its render loop and audio stop with the screen.
    _iframe?.src = 'about:blank';
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // An iframe takes every click above it, so step aside while a dialog is open.
    _iframe?.style.pointerEvents = (ModalRoute.isCurrentOf(context) ?? true) ? 'auto' : 'none';
    return HtmlElementView(viewType: _viewType);
  }
}
