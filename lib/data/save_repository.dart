import 'player_save.dart';
import 'save_codec.dart';
import 'save_store.dart';

class SaveRepository {
  SaveRepository({SaveStore? store}) : _store = store ?? createSaveStore();

  final SaveStore _store;
  Future<void> _queue = Future.value();

  /// Runs store work one job at a time, so overlapping saves cannot interleave.
  Future<void> _enqueue(Future<void> Function() job) {
    final next = _queue.then((_) => job());
    _queue = next.catchError((_) {});
    return next;
  }

  Future<PlayerSave> load() async {
    final primary = await _store.read('save_v1');
    final decoded = primary == null ? null : decodeSave(primary);
    if (decoded != null) return PlayerSave.fromJson(decoded);
    final backup = await _store.read('save_v1_bak');
    final bak = backup == null ? null : decodeSave(backup);
    if (bak != null) {
      final save = PlayerSave.fromJson(bak)..recovered = true;
      return save;
    }
    final fresh = PlayerSave.fresh();
    if (primary != null || backup != null) fresh.recovered = true;
    return fresh;
  }

  Future<void> write(PlayerSave save) {
    final encoded = encodeSave(save.toJson());
    return _enqueue(() => _write(encoded));
  }

  Future<void> _write(String encoded) async {
    final previous = await _store.read('save_v1');
    if (previous != null && decodeSave(previous) != null) {
      await _store.write('save_v1_bak', previous);
    }
    await _store.writeAtomic('save_v1', encoded);
  }

  Future<void> reset() => _enqueue(() async {
        await _store.delete('save_v1');
        await _store.delete('save_v1_bak');
      });
}
