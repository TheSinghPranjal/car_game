import 'package:car_race/bridge/session_messages.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('session messages round-trip and reject wrong versions', () {
    final msg = SessionMessage(type: 'session.launch', payload: {'cityId': 'neon_bay'});
    final parsed = SessionMessage.parse(msg.encode());
    expect(parsed, isNotNull);
    expect(parsed!.payload['cityId'], 'neon_bay');
    expect(SessionMessage.parse({'v': 99, 'type': 'session.launch', 'payload': {}}), isNull);
  });
}
