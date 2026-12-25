import 'package:car_race/app_state.dart';
import 'package:car_race/data/save_repository.dart';
import 'package:car_race/data/save_store_stub.dart';
import 'package:car_race/features/screens.dart';
import 'package:car_race/main.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('Splash shows STREET RUSH 3D and Lazy Bear Club branding', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          saveRepoProvider.overrideWithValue(SaveRepository(store: MemorySaveStore())),
        ],
        child: const StreetRushApp(),
      ),
    );
    expect(find.text('STREET RUSH 3D'), findsOneWidget);
    expect(find.text('by "The Lazy Bear Club"'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1600));
    await tester.pumpAndSettle();
    expect(find.text('Create Profile'), findsOneWidget);
  });

  testWidgets('Profile screen asks for a street name', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: MaterialApp(home: ProfileScreen())));
    expect(find.text('Create Profile'), findsOneWidget);
    expect(find.text('START CAREER'), findsOneWidget);
  });
}
