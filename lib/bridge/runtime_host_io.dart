import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'runtime_asset_server.dart';
import 'session_messages.dart';

/// True for addresses on the runtime's own server: same scheme, host and port.
bool isRuntimePage(String url, Uri page) {
  final to = Uri.tryParse(url);
  return to != null && to.scheme == page.scheme && to.host == page.host && to.port == page.port;
}

class RuntimeHost extends StatefulWidget {
  const RuntimeHost({super.key, required this.onMessage, required this.onReady});
  final void Function(SessionMessage message) onMessage;
  final void Function(void Function(SessionMessage message) send) onReady;

  @override
  State<RuntimeHost> createState() => _RuntimeHostState();
}

class _RuntimeHostState extends State<RuntimeHost> {
  final _server = RuntimeAssetServer();
  WebViewController? _controller;

  @override
  void initState() {
    super.initState();
    _open();
  }

  Future<void> _open() async {
    try {
      final page = await _server.start();
      if (!mounted) {
        await _server.stop();
        return;
      }
      final controller = WebViewController();
      Future<void> send(SessionMessage message) async {
        try {
          await controller.runJavaScript('window.streetRushReceive(${jsonEncode(message.toJson())});');
        } catch (e) {
          _fail('$e');
        }
      }

      void ready() {
        if (mounted) widget.onReady(send);
      }

      await controller.setJavaScriptMode(JavaScriptMode.unrestricted);
      await controller.addJavaScriptChannel(
        'StreetRushBridge',
        onMessageReceived: (msg) {
          final parsed = SessionMessage.parse(msg.message);
          if (parsed == null || !mounted) return;
          // Page-finished can fire before the modules have run, so wait for the runtime itself.
          if (parsed.type == 'session.ready') ready();
          widget.onMessage(parsed);
        },
      );
      await controller.setNavigationDelegate(
        NavigationDelegate(
          // The runtime never leaves its own page.
          onNavigationRequest: (request) => isRuntimePage(request.url, page) ? NavigationDecision.navigate : NavigationDecision.prevent,
          onWebResourceError: (error) {
            if (error.isForMainFrame ?? true) _fail(error.description);
          },
        ),
      );
      if (!mounted) return;
      setState(() => _controller = controller);
      await controller.loadRequest(page);
    } catch (e) {
      _fail('$e');
    }
  }

  void _fail(String detail) {
    if (!mounted) return;
    widget.onMessage(SessionMessage(type: 'session.error', payload: {'reason': 'runtime_unavailable', 'detail': detail}));
  }

  @override
  void dispose() {
    _server.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return controller == null ? const ColoredBox(color: Colors.black) : WebViewWidget(controller: controller);
  }
}
