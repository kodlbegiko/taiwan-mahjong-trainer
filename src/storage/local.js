import { createDecisionRecord } from '../training/records.js';
import {
  ARCHIVE_STORAGE_KEY, V2_ARCHIVE_STORAGE_KEY, LEGACY_SESSION_KEY, emptyArchive, exportTrainingJSON,
  importTrainingJSON, mergeArchives, migrateArchive, validateArchive,
} from './archive.js';

/**
 * Optional browser adapter. Core generation and scoring work without storage.
 * No window/document access or network dependency during module import.
 */
export function createLocalTrainingStore(storage = null, {
  key = ARCHIVE_STORAGE_KEY,
  legacyKey = LEGACY_SESSION_KEY,
  v2Key = V2_ARCHIVE_STORAGE_KEY,
} = {}) {
  let memory = null;
  const pendingAppends = new Map();
  function readSnapshot() {
    const raw = storage?.getItem(key) ?? null;
    if (raw !== null) return { raw, archive: importTrainingJSON(raw) };
    const oldV2 = storage?.getItem(v2Key);
    const oldV1 = storage?.getItem(legacyKey);
    const archive = oldV2 ? importTrainingJSON(oldV2)
      : oldV1 ? migrateArchive(JSON.parse(oldV1)) : emptyArchive();
    // A v2 archive could have been created independently without importing v1 stats.
    // Avoid overwriting either key; import the old sessions only if none were carried over.
    if (oldV2 && oldV1 && archive.legacySessions.length === 0) {
      archive.legacySessions = migrateArchive(JSON.parse(oldV1)).legacySessions;
    }
    return { raw, archive };
  }
  function load() {
    if (memory) return JSON.parse(JSON.stringify(memory));
    try {
      memory = readSnapshot().archive;
    } catch {
      // Browsers can deny storage; malformed existing data stays untouched.
      memory = emptyArchive();
    }
    return JSON.parse(JSON.stringify(memory));
  }
  function save(archive) {
    validateArchive(archive);
    // Explicit archive replacement (such as clear) does not restore pending entries.
    pendingAppends.clear();
    memory = JSON.parse(JSON.stringify(archive));
    try { storage?.setItem(key, exportTrainingJSON(memory)); }
    catch { /* Session still works in memory if private mode / quota fail. */ }
    return load();
  }
  function addDecision(exercise, choice, options) {
    const archive = load();
    const record = createDecisionRecord(exercise, choice, options);
    if (archive.records.some(item => item.id === record.id)) throw new RangeError('作答 ID 已存在，請提供不同 attemptId');
    const known = archive.exercises.find(item => item.id === exercise.id);
    if (known && JSON.stringify(known) !== JSON.stringify(exercise)) throw new RangeError('同 ID 的題目資料不一致');
    if (!known) archive.exercises.push(exercise);
    archive.records.push(record);
    save(archive);
    return record;
  }
  // Used by the long-lived classic UI, which shares v3 with the Academy.
  // Only append locally unsaved attempts to the current archive; do not restore
  // previously persisted records that were subsequently removed in another view.
  function appendDecision(exercise, choice, options) {
    const record = createDecisionRecord(exercise, choice, options);
    let snapshot = null;
    if (storage) {
      try { snapshot = readSnapshot(); }
      catch { /* Do not overwrite a newer corrupt or inaccessible archive. */ }
    }
    const latest = snapshot?.archive ?? load();
    const records = new Map(latest.records.map(item => [item.id, item]));
    const exercises = new Map(latest.exercises.map(item => [item.id, item]));
    if (records.has(record.id) || pendingAppends.has(record.id)) {
      throw new RangeError('作答 ID 已存在，請提供不同 attemptId');
    }
    for (const entry of [...pendingAppends.values(), record]) {
      const existing = records.get(entry.id);
      if (existing && JSON.stringify(existing) !== JSON.stringify(entry)) {
        throw new RangeError('同 ID 的作答資料不一致，未更新封存');
      }
      const question = entry.exerciseSnapshot;
      const known = exercises.get(question.id);
      if (known && JSON.stringify(known) !== JSON.stringify(question)) {
        throw new RangeError('同 ID 的題目資料不一致，未更新封存');
      }
      if (!existing) records.set(entry.id, entry);
      if (!known) exercises.set(question.id, question);
    }
    const draft = {...latest, exercises:[...exercises.values()], records:[...records.values()]};
    memory = JSON.parse(JSON.stringify(draft));
    pendingAppends.set(record.id, record);

    let durable = false;
    if (snapshot) {
      try {
        const bytes = exportTrainingJSON(draft);
        // Reduce cross-tab conflicts; localStorage is not atomic compare-and-set.
        if ((storage.getItem(key) ?? null) === snapshot.raw) {
          storage.setItem(key, bytes);
          durable = storage.getItem(key) === bytes;
        }
      } catch { /* Keep only unsaved appends pending and preserve persisted bytes. */ }
    }
    if (durable) pendingAppends.clear();
    return { record, durable };
  }
  function importJSON(json, { merge = false } = {}) {
    const incoming = importTrainingJSON(json);
    return save(merge ? mergeArchives(load(), incoming) : incoming);
  }
  return { load, save, addDecision, appendDecision, importJSON, exportJSON: () => exportTrainingJSON(load()) };
}
