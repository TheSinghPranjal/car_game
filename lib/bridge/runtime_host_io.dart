import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'session_messages.dart';

class RuntimeHost extends StatefulWidget {
  const RuntimeHost({super.key, required this.onMessage, required this.onReady});
  final void Function(SessionMessage message) onMessage;
  final void Function(void Function(SessionMessage message) send) onReady;

  @override
  State<RuntimeHost> createState() => _RuntimeHostState();
}

class _RuntimeHostState extends State<RuntimeHost> {
  late final WebViewController _controller;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel(
        'StreetRushBridge',
        onMessageReceived: (msg) {
          final parsed = SessionMessage.parse(msg.message);
          if (parsed != null) widget.onMessage(parsed);
        },
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) {
            widget.onReady((message) {
              final raw = jsonEncode(message.toJson());
              _controller.runJavaScript('window.streetRushReceive($raw);');
            });
          },
        ),
      )
      ..loadFlutterAsset('assets/runtime/index.html');
  }

  @override
  Widget build(BuildContext context) {
    return WebViewWidget(controller: _controller);
  }
}
