import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../app/theme.dart';
import '../app_state.dart';
import '../data/models.dart';

/// Picture of a car in the player's own paint, or the factory paint when [stock] or not owned.
/// Regenerate the layers with `node tool/render_art.mjs cars`.
class CarArt extends ConsumerWidget {
  const CarArt(this.carId, {super.key, this.locked = false, this.stock = false, this.paint});
  final String carId;
  final bool locked;
  final bool stock;
  final String? paint;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final game = ref.watch(gameProvider);
    var color = paint;
    if (color == null && !stock && (game.save?.ownedCarIds.contains(carId) ?? false)) color = game.save!.lookFor(carId)['paint'];
    if (color == null || color.isEmpty) color = game.catalog?.defaultPaint(game.catalog!.car(carId)) ?? '#D8DEE9';
    return Semantics(
      image: true,
      label: game.catalog?.car(carId).name,
      child: Opacity(opacity: locked ? 0.45 : 1, child: _PaintedCar(carId, _lit(hexColor(color)))),
    );
  }
}

/// Studio light is tone mapped, so paint darkens faster than white does. Fitted to real renders.
Color _lit(Color c) => Color.from(alpha: 1, red: pow(c.r, 1.6).toDouble(), green: pow(c.g, 1.6).toDouble(), blue: pow(c.b, 1.6).toDouble());

/// Adds the paint layer, tinted, on top of the unpainted car.
class _PaintedCar extends StatefulWidget {
  const _PaintedCar(this.carId, this.color);
  final String carId;
  final Color color;

  @override
  State<_PaintedCar> createState() => _PaintedCarState();
}

class _PaintedCarState extends State<_PaintedCar> {
  final _streams = <(ImageStream, ImageStreamListener)>[];
  ImageInfo? _body;
  ImageInfo? _paint;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _load();
  }

  @override
  void didUpdateWidget(_PaintedCar old) {
    super.didUpdateWidget(old);
    if (old.carId != widget.carId) _load();
  }

  void _load() {
    _release();
    void listen(String name, void Function(ImageInfo) keep) {
      final stream = AssetImage('assets/images/cars/$name.webp').resolve(createLocalImageConfiguration(context));
      final listener = ImageStreamListener((info, _) => setState(() => keep(info)), onError: (_, _) {});
      stream.addListener(listener);
      _streams.add((stream, listener));
    }

    listen(widget.carId, (i) => _body = i);
    listen('${widget.carId}_paint', (i) => _paint = i);
  }

  void _release() {
    for (final (stream, listener) in _streams) {
      stream.removeListener(listener);
    }
    _streams.clear();
    _body?.dispose();
    _paint?.dispose();
    _body = _paint = null;
  }

  @override
  void dispose() {
    _release();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AspectRatio(aspectRatio: 2, child: CustomPaint(painter: _CarPainter(_body?.image, _paint?.image, widget.color)));
}

class _CarPainter extends CustomPainter {
  _CarPainter(this.body, this.paintLayer, this.color);
  final ui.Image? body;
  final ui.Image? paintLayer;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final (base, coat) = (body, paintLayer);
    if (base == null || coat == null) return;
    final from = Rect.fromLTWH(0, 0, base.width.toDouble(), base.height.toDouble());
    final to = Offset.zero & size;
    canvas
      ..saveLayer(to, Paint())
      ..drawImageRect(base, from, to, Paint()..filterQuality = FilterQuality.medium)
      ..drawImageRect(
        coat,
        from,
        to,
        Paint()
          ..filterQuality = FilterQuality.medium
          ..blendMode = BlendMode.plus
          ..colorFilter = ColorFilter.mode(color, BlendMode.modulate),
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_CarPainter old) => old.body != body || old.paintLayer != paintLayer || old.color != color;
}

class CityArt extends StatelessWidget {
  const CityArt(this.cityId, {super.key, this.locked = false});
  final String cityId;
  final bool locked;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/images/cities/$cityId.webp',
      fit: BoxFit.cover,
      alignment: const Alignment(0, -0.6),
      color: locked ? const Color(0xB30A0E15) : null,
      colorBlendMode: locked ? BlendMode.srcATop : null,
      errorBuilder: (_, _, _) => const ColoredBox(color: Rush.raised),
    );
  }
}

/// City picture fading into the app background, for behind content.
class CityBackdrop extends StatelessWidget {
  const CityBackdrop(this.cityId, {super.key, this.strength = 0.55});
  final String cityId;
  final double strength;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        Opacity(opacity: strength, child: CityArt(cityId)),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x990A0E15), Color(0x330A0E15), Rush.bg], stops: [0, 0.35, 0.95]),
          ),
        ),
      ],
    );
  }
}

/// The route as driven, with the start marked.
class TrackMap extends StatelessWidget {
  const TrackMap(this.track, {super.key, this.color = Rush.electric});
  final TrackDef track;
  final Color color;

  @override
  Widget build(BuildContext context) => Semantics(label: 'Map of ${track.name}', child: CustomPaint(painter: _TrackPainter(track, color), child: const SizedBox.expand()));
}

class _TrackPainter extends CustomPainter {
  _TrackPainter(this.track, this.color);
  final TrackDef track;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final pts = track.points;
    if (pts.length < 2) return;
    final xs = pts.map((p) => p.$1);
    final zs = pts.map((p) => p.$2);
    final (x0, x1, z0, z1) = (xs.reduce(min), xs.reduce(max), zs.reduce(min), zs.reduce(max));
    const pad = 16.0;
    final scale = min((size.width - pad * 2) / max(1, x1 - x0), (size.height - pad * 2) / max(1, z1 - z0));
    Offset at((double, double) p) => Offset(size.width / 2 - (p.$1 - (x0 + x1) / 2) * scale, size.height / 2 - (p.$2 - (z0 + z1) / 2) * scale);

    // Curve through segment midpoints so corners look like road, not joints.
    final o = pts.map(at).toList();
    final path = Path();
    Offset mid(Offset a, Offset b) => (a + b) / 2;
    if (track.closed) {
      final first = mid(o.last, o.first);
      path.moveTo(first.dx, first.dy);
      for (var i = 0; i < o.length; i++) {
        final m = mid(o[i], o[(i + 1) % o.length]);
        path.quadraticBezierTo(o[i].dx, o[i].dy, m.dx, m.dy);
      }
      path.close();
    } else {
      path.moveTo(o.first.dx, o.first.dy);
      for (var i = 1; i < o.length - 1; i++) {
        final m = mid(o[i], o[i + 1]);
        path.quadraticBezierTo(o[i].dx, o[i].dy, m.dx, m.dy);
      }
      path.lineTo(o.last.dx, o.last.dy);
    }
    Paint stroke(double w, Color c) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = w
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..color = c;
    canvas
      ..drawPath(path, stroke(11, Rush.line))
      ..drawPath(path, stroke(4, color))
      ..drawCircle(o.first, 6, Paint()..color = Rush.snow);
    if (!track.closed) canvas.drawCircle(o.last, 6, Paint()..color = Rush.red);
  }

  @override
  bool shouldRepaint(_TrackPainter old) => old.track != track || old.color != color;
}
