// =============================================================================
// word-store.js — the pitch data, keyed by word
// =============================================================================
//
// { "食べる": { accent: 2, mora: 2, date, modified, note, symbols, … } }
//
// Sharded across pitchDB_00 … pitchDB_3f by the hash in shards.js, and merged
// back into one flat object on the way in.

const PITCH_DB_PREFIX = 'pitchDB_';

const PITCH_DB_KEYS = pitchShardKeyList(PITCH_DB_PREFIX);

function pitchShardKey(word) {
  return PITCH_DB_KEYS[pitchShardIndex(word)];
}

function isPitchShardKey(key) {
  return key.startsWith(PITCH_DB_PREFIX);
}

async function loadPitchDB() {
  const stored = await chrome.storage.local.get(PITCH_DB_KEYS);
  const db = {};
  for (const key of PITCH_DB_KEYS) Object.assign(db, stored[key]);
  return db;
}

function pitchShardsFor(db, words) {
  return shardsFor(db, words, pitchShardKey);
}

function pitchAllShards(db) {
  return allShardsFor(db, PITCH_DB_KEYS, pitchShardKey);
}
