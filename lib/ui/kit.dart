import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../app/theme.dart';
import '../app_state.dart';

Future<T?> open<T>(BuildContext context, Widget page) => Navigator.of(context).push<T>(_route(page));

Future<T?> replaceWith<T>(BuildContext context, Widget page) => Navigator.of(context).pushReplacement<T, void>(_route(page));

Route<T> _route<T>(Widget page) => PageRouteBuilder<T>(
  pageBuilder: (_, _, _) => page,
  transitionDuration: const Duration(milliseconds: 180),
  transitionsBuilder: (_, animation, _, child) => FadeTransition(opacity: animation, child: child),
);

void notify(BuildContext context, String text) => ScaffoldMessenger.of(context)
  ..hideCurrentSnackBar()
  ..showSnackBar(SnackBar(content: Text(text, textAlign: TextAlign.center)));

Future<bool> confirm(BuildContext context, {required String title, required String body, required String action, bool danger = false}) async {
  final yes = await showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('Cancel')),
        RushButton(action, danger: danger, onPressed: () => Navigator.pop(dialog, true)),
      ],
    ),
  );
  return yes ?? false;
}

/// Standard screen: title bar with wallet, then content that respects notches.
class RushPage extends StatelessWidget {
  const RushPage({super.key, required this.title, required this.child, this.actions = const [], this.backdrop, this.showWallet = true});
  final String title;
  final Widget child;
  final List<Widget> actions;
  final Widget? backdrop;
  final bool showWallet;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          ?backdrop,
          SafeArea(
            minimum: const EdgeInsets.symmetric(horizontal: 16),
            child: Column(
              children: [
                SizedBox(
                  height: 54,
                  child: Row(
                    children: [
                      if (Navigator.canPop(context)) IconButton(tooltip: 'Back', icon: const Icon(Icons.arrow_back), onPressed: () => Navigator.maybePop(context)),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(title, style: Rush.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                      ),
                      ...actions,
                      if (showWallet) const Wallet(),
                    ],
                  ),
                ),
                Expanded(child: child),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class Wallet extends ConsumerWidget {
  const Wallet({super.key, this.labelled = false});

  /// Spells out what the number is, for the home screen.
  final bool labelled;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final save = ref.watch(gameProvider).save;
    if (save == null) return const SizedBox.shrink();
    return Semantics(
      label: '${save.credits} credits',
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.toll, color: Rush.amber, size: 20),
          const SizedBox(width: 6),
          Text(credits(save.credits), style: Rush.strong.copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
          if (labelled) const Text(' credits', style: Rush.small),
        ],
      ),
    );
  }
}

/// Slanted call to action.
class RushButton extends StatelessWidget {
  const RushButton(this.label, {super.key, required this.onPressed, this.icon, this.danger = false, this.quiet = false, this.large = false, this.expand = false});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool danger;
  final bool quiet;
  final bool large;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    final fill = !enabled || quiet ? Rush.raised : (danger ? Rush.red : Rush.electric);
    final ink = !enabled ? Rush.muted : (quiet ? Rush.snow : (danger ? Colors.white : Rush.bg));
    return Semantics(
      container: true,
      button: true,
      enabled: enabled,
      child: Material(
        color: fill,
        shape: const _Slant(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onPressed,
          child: Container(
            constraints: BoxConstraints(minHeight: large ? 58 : 48, minWidth: 72),
            padding: EdgeInsets.symmetric(horizontal: large ? 30 : 22),
            child: Row(
              mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (icon != null) ...[Icon(icon, size: large ? 24 : 19, color: ink), const SizedBox(width: 8)],
                Flexible(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: large ? 20 : 15, fontWeight: FontWeight.w900, fontStyle: FontStyle.italic, color: ink),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Slant extends ShapeBorder {
  const _Slant();

  @override
  EdgeInsetsGeometry get dimensions => EdgeInsets.zero;

  @override
  Path getOuterPath(Rect r, {TextDirection? textDirection}) {
    final cut = r.height * 0.22;
    return Path()..addPolygon([Offset(r.left + cut, r.top), r.topRight, Offset(r.right - cut, r.bottom), r.bottomLeft], true);
  }

  @override
  Path getInnerPath(Rect rect, {TextDirection? textDirection}) => getOuterPath(rect);

  @override
  void paint(Canvas canvas, Rect rect, {TextDirection? textDirection}) {}

  @override
  ShapeBorder scale(double t) => this;
}

class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.onTap, this.selected = false, this.padding = const EdgeInsets.all(12), this.color});
  final Widget child;
  final VoidCallback? onTap;
  final bool selected;
  final EdgeInsets padding;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color ?? (selected ? Rush.raised : Rush.panel),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Rush.radius),
        side: selected ? const BorderSide(color: Rush.electric, width: 2) : BorderSide.none,
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

/// Row of choices where exactly one is on. Scrolls sideways when it does not fit.
class Choices<T> extends StatelessWidget {
  const Choices({super.key, required this.options, required this.value, required this.onChanged});
  final Map<T, String> options;
  final T value;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 44,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (final MapEntry(:key, value: label) in options.entries)
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: Semantics(
                  selected: key == value,
                  button: true,
                  child: Material(
                    color: key == value ? Rush.electric : Rush.raised,
                    borderRadius: BorderRadius.circular(8),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => onChanged(key),
                      child: Container(
                        constraints: const BoxConstraints(minHeight: 44, minWidth: 48),
                        alignment: Alignment.center,
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        child: Text(
                          label,
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: key == value ? Rush.bg : Rush.snow),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class Meter extends StatelessWidget {
  const Meter(this.value, {super.key, this.color = Rush.electric, this.preview, this.height = 6});
  final double value;

  /// Where the bar would end after a purchase.
  final double? preview;
  final Color color;
  final double height;

  @override
  Widget build(BuildContext context) {
    Widget bar(double v, Color c) => FractionallySizedBox(
      widthFactor: v.clamp(0, 1).toDouble(),
      alignment: Alignment.centerLeft,
      child: ColoredBox(color: c, child: const SizedBox.expand()),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(height),
      child: SizedBox(
        height: height,
        child: Stack(
          children: [
            const ColoredBox(color: Rush.line, child: SizedBox.expand()),
            if (preview != null) bar(preview!, Rush.green),
            bar(value, color),
          ],
        ),
      ),
    );
  }
}

/// Label and value on one line with a bar beneath.
class StatRow extends StatelessWidget {
  const StatRow(this.label, this.value, this.fill, {super.key, this.preview});
  final String label;
  final String value;
  final double fill;
  final double? preview;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(child: Text(label, style: Rush.small)),
              Text(
                value,
                style: Rush.small.copyWith(color: Rush.snow, fontWeight: FontWeight.w700),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Meter(fill, preview: preview),
        ],
      ),
    );
  }
}

class Fact extends StatelessWidget {
  const Fact(this.label, this.value, {super.key, this.color = Rush.snow});
  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(value, style: Rush.title.copyWith(color: color), maxLines: 1),
        Text(label, style: Rush.small, maxLines: 1),
      ],
    );
  }
}

/// One to five filled blocks.
class Difficulty extends StatelessWidget {
  const Difficulty(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context) {
    final level = difficultyLevels.indexOf(id) + 1;
    return Semantics(
      label: 'Difficulty $level of 5',
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < 5; i++) Container(width: 5, height: 13, margin: const EdgeInsets.only(right: 3), color: i < level ? (level >= 4 ? Rush.red : Rush.amber) : Rush.line),
        ],
      ),
    );
  }
}

class MedalIcon extends StatelessWidget {
  const MedalIcon(this.medal, {super.key, this.size = 24});
  final String? medal;
  final double size;

  static const colors = {'gold': Color(0xFFFFC83D), 'silver': Color(0xFFC9D3E0), 'bronze': Color(0xFFD08A54)};

  @override
  Widget build(BuildContext context) {
    final color = colors[medal];
    return Semantics(
      label: color == null ? 'No medal' : '$medal medal',
      child: Icon(color == null ? Icons.circle_outlined : Icons.workspace_premium, color: color ?? Rush.line, size: size),
    );
  }
}

/// List row used across career, events and rivals.
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.title, this.subtitle, this.leading, this.trailing, this.onTap, this.dimmed = false});
  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? trailing;
  final VoidCallback? onTap;
  final bool dimmed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Panel(
        onTap: onTap,
        child: Opacity(
          opacity: dimmed ? 0.6 : 1,
          child: Row(
            children: [
              if (leading != null) ...[leading!, const SizedBox(width: 12)],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Rush.strong),
                    if (subtitle != null) Text(subtitle!, style: Rush.small),
                  ],
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: 10), trailing!],
            ],
          ),
        ),
      ),
    );
  }
}
