import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';
import '../../app_state.dart';
import '../../ui/kit.dart';
import '../onboarding/onboarding.dart';

enum _Section { graphics, controls, driving, sound, save, about }

const _sections = {
  _Section.graphics: ('Graphics', Icons.auto_awesome),
  _Section.controls: ('Controls', Icons.sports_esports),
  _Section.driving: ('Driving and view', Icons.speed),
  _Section.sound: ('Sound', Icons.volume_up),
  _Section.save: ('Saved career', Icons.save),
  _Section.about: ('About', Icons.info_outline),
};

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  _Section _section = _Section.graphics;

  @override
  Widget build(BuildContext context) {
    return RushPage(
      title: 'Settings',
      showWallet: false,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 210,
            child: ListView(
              children: [
                for (final MapEntry(:key, value: (label, icon)) in _sections.entries)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Panel(
                      selected: key == _section,
                      color: key == _section ? null : Colors.transparent,
                      onTap: () => setState(() => _section = key),
                      child: Row(children: [Icon(icon, size: 20, color: key == _section ? context.rush.electric : context.rush.muted), const SizedBox(width: 10), Expanded(child: Text(label, style: context.rush.strong))]),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 20),
          Expanded(
            child: ListView(
              key: ValueKey(_section),
              padding: const EdgeInsets.only(bottom: 20),
              children: switch (_section) {
                _Section.graphics => const [
                    _Pick('Theme', 'themeMode', {'system': 'System default', 'light': 'Light', 'dark': 'Dark'}, 'system', help: 'Menus only. Races always look the same.'),
                    _Pick('Quality', 'graphicsPreset', {'low': 'Low', 'medium': 'Medium', 'high': 'High', 'ultra': 'Ultra'}, 'high', help: 'Lower quality runs faster and saves battery.'),
                    _Toggle('Motion blur', 'motionBlur', 'Blurs the road at speed. High and ultra only.'),
                    _Pick('Races start at', 'timeOfDay', timeNames, 'day'),
                    _Toggle('Day and night cycle', 'dayNightCycle', 'Time passes while you drive.'),
                  ],
                _Section.controls => const [
                    _Pick('Steering', 'controlScheme', {'buttons': 'Slide pad', 'wheel': 'Wheel', 'tilt': 'Tilt phone'}, 'buttons'),
                    _Pick('Steer with', 'controlLayout', {'standard': 'Left hand', 'mirrored': 'Right hand'}, 'standard'),
                    _Pick('Button size', 'controlSize', {'compact': 'Compact', 'normal': 'Normal', 'large': 'Large'}, 'normal'),
                    _Pick('Button height', 'controlHeight', {'low': 'Low', 'normal': 'Normal', 'high': 'High'}, 'normal'),
                    _Amount('Steering sensitivity', 'sensitivity', 1, min: 0.5, max: 2),
                    _Amount('Dead zone', 'deadZone', 0.08, max: 0.3),
                  ],
                _Section.driving => const [
                    _Pick('Handling', 'handlingPreset', {'beginner': 'Beginner', 'balanced': 'Balanced', 'sport': 'Sport', 'drift': 'Drift', 'offroad': 'Off-road', 'professional': 'Professional'}, 'balanced', help: 'Beginner helps most with steering and grip.'),
                    _Pick('Gears', 'transmission', {'auto': 'Automatic', 'manual': 'Manual'}, 'auto'),
                    _Pick('Camera', 'camera', {'chase': 'Chase', 'hood': 'Hood', 'cockpit': 'Cockpit'}, 'chase'),
                    _Amount('Camera distance', 'cameraDistance', 1, min: 0.75, max: 1.5),
                    _Pick('Speed in', 'units', {'kmh': 'km/h', 'mph': 'mph'}, 'kmh'),
                    _Amount('Race display size', 'hudScale', 1, min: 0.8, max: 1.3),
                    _Players(),
                  ],
                _Section.sound => const [
                    _Amount('Effects and engine', 'masterVolume', 0.7),
                    _Amount('Music', 'musicVolume', 0.35),
                  ],
                _Section.save => const [_SavePanel()],
                _Section.about => [
                    Text('STREET RUSH 3D', style: context.rush.display),
                    const SizedBox(height: 6),
                    Text('Made by The Lazy Bear Club. Every car, city, rival and sound is original and fictional. Plays fully offline; nothing is sent anywhere.', style: context.rush.body),
                    const SizedBox(height: 16),
                    Align(alignment: Alignment.centerLeft, child: RushButton('How to play', quiet: true, onPressed: () => open(context, const TutorialScreen(replay: true)))),
                    const SizedBox(height: 10),
                    Align(alignment: Alignment.centerLeft, child: RushButton('Licences', quiet: true, onPressed: () => showLicensePage(context: context, applicationName: 'STREET RUSH 3D'))),
                  ],
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field(this.label, this.child, {this.help});
  final String label;
  final Widget child;
  final String? help;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [Text(label, style: context.rush.strong), if (help != null) Text(help!, style: context.rush.small), const SizedBox(height: 7), child],
      ),
    );
  }
}

class _Pick extends ConsumerWidget {
  const _Pick(this.label, this.setting, this.options, this.fallback, {this.help});
  final String label;
  final String setting;
  final Map<String, String> options;
  final String fallback;
  final String? help;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = '${ref.watch(gameProvider).save!.settings[setting] ?? fallback}';
    return _Field(label, Choices<String>(options: options, value: value, onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({setting: v})), help: help);
  }
}

class _Players extends ConsumerWidget {
  const _Players();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ((ref.watch(gameProvider).save!.settings['maxLanPlayers'] as num?)?.toInt() ?? 6).clamp(6, 10);
    return _Field(
      'Most racers in a friends race',
      Choices<int>(options: {for (var i = 6; i <= 10; i++) i: '$i'}, value: value, onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({'maxLanPlayers': v})),
    );
  }
}

class _Toggle extends ConsumerWidget {
  const _Toggle(this.label, this.setting, this.help);
  final String label;
  final String setting;
  final String help;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: MergeSemantics(
        child: Row(
          children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, style: context.rush.strong), Text(help, style: context.rush.small)])),
            Switch(
              value: ref.watch(gameProvider).save!.settings[setting] != false,
              onChanged: (v) => ref.read(gameProvider.notifier).updateSettings({setting: v}),
            ),
          ],
        ),
      ),
    );
  }
}

/// Moves freely while dragging and saves once, on release.
class _Amount extends ConsumerStatefulWidget {
  const _Amount(this.label, this.setting, this.fallback, {this.min = 0, this.max = 1});
  final String label;
  final String setting;
  final double fallback;
  final double min;
  final double max;

  @override
  ConsumerState<_Amount> createState() => _AmountState();
}

class _AmountState extends ConsumerState<_Amount> {
  late double _value =
      ((ref.read(gameProvider).save!.settings[widget.setting] as num?)?.toDouble() ?? widget.fallback).clamp(widget.min, widget.max);

  @override
  Widget build(BuildContext context) {
    return _Field(
      '${widget.label}  ·  ${(_value * 100).round()}%',
      Slider(
        value: _value,
        min: widget.min,
        max: widget.max,
        divisions: 20,
        label: '${(_value * 100).round()}%',
        onChanged: (v) => setState(() => _value = v),
        onChangeEnd: (v) => ref.read(gameProvider.notifier).updateSettings({widget.setting: v}),
      ),
    );
  }
}

class _SavePanel extends ConsumerWidget {
  const _SavePanel();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final save = ref.watch(gameProvider).save!;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(save.profileName, style: context.rush.title),
        Text('${save.wins} wins, ${save.ownedCarIds.length} cars, ${credits(save.credits)} credits. Saved on this device after every race and purchase.', style: context.rush.body),
        if (save.recovered)
          Padding(padding: const EdgeInsets.only(top: 10), child: Text('The last save was damaged, so the game went back to an earlier copy or started again.', style: context.rush.body.copyWith(color: context.rush.amber))),
        const SizedBox(height: 20),
        RushButton(
          'Erase career',
          danger: true,
          onPressed: () async {
            final yes = await confirm(
              context,
              title: 'Erase this career?',
              body: 'Cars, credits, records and settings will be deleted from this device. This cannot be undone.',
              action: 'Erase',
              danger: true,
            );
            if (!yes) return;
            await ref.read(gameProvider.notifier).resetCareer();
            if (context.mounted) {
              Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute<void>(builder: (_) => const ProfileScreen()), (_) => false);
            }
          },
        ),
      ],
    );
  }
}
