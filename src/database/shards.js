// =============================================================================
// shards.js — how everything in this folder is laid out in chrome.storage.local
// =============================================================================
//
// The shard count, the hash that decides where a word goes, and the two shapes
// of write. Shared by both stores, and knows about neither.

const PITCH_DB_SHARDS = 64;

function pitchShardKeyList(prefix) {
  return Array.from(
    { length: PITCH_DB_SHARDS },
    (unused, i) => prefix + i.toString(16).padStart(2, '0')
  );
}

function pitchShardIndex(word) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < word.length; i++) {
    hash ^= word.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % PITCH_DB_SHARDS;
}

function shardsFor(all, words, keyOf) {
  const patch = {};
  for (const word of words) {
    patch[keyOf(word)] = {};
  }
  for (const word in all) {
    const key = keyOf(word);
    if (patch[key]) patch[key][word] = all[word];
  }
  return patch;
}

function allShardsFor(all, keys, keyOf) {
  const patch = {};
  for (const key of keys) patch[key] = {};
  for (const word in all) patch[keyOf(word)][word] = all[word];
  return patch;
}
