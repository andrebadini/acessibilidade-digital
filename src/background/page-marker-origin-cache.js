const KEYS = Object.freeze([
  'auditId', 'tabId', 'windowId', 'documentId', 'urlSessionDigest', 'createdAt', 'expiresAt',
]);
const IDENTIFIER = /^[A-Za-z0-9._:-]{1,200}$/u;
const DOCUMENT_ID = /^[A-Za-z0-9._:-]{1,240}$/u;
const DIGEST = /^hmac-sha256:[A-Za-z0-9_-]{43}$/u;
const RESERVED = new Set(['__proto__', 'prototype', 'constructor']);
const TTL_MS = 1_800_000;
const CAPACITY = 128;

/** The lifetime the cache itself accepts, so callers cannot hand it a record it must reject. */
export const PAGE_MARKER_ORIGIN_TTL_MS = TTL_MS;

function exactData(value, expectedKeys) {
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const prototype = Reflect.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;
    const keys = Reflect.ownKeys(value);
    if (keys.length !== expectedKeys.length || keys.some(key => !expectedKeys.includes(key))) return null;
    const result = {};
    for (const key of expectedKeys) {
      const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return null;
      result[key] = descriptor.value;
    }
    return result;
  } catch {
    return null;
  }
}

function validId(value) {
  return typeof value === 'string' && IDENTIFIER.test(value) && !RESERVED.has(value);
}

function nonnegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validOrigin(record) {
  return record && validId(record.auditId) && nonnegativeInteger(record.tabId) &&
    nonnegativeInteger(record.windowId) && typeof record.documentId === 'string' &&
    DOCUMENT_ID.test(record.documentId) && typeof record.urlSessionDigest === 'string' &&
    DIGEST.test(record.urlSessionDigest) && nonnegativeInteger(record.createdAt) &&
    nonnegativeInteger(record.expiresAt) && record.expiresAt > record.createdAt &&
    record.expiresAt - record.createdAt <= TTL_MS;
}

/**
 * Chave única em `storage.session` com as procedências vivas. O worker MV3 dorme depois de ~30 s sem
 * eventos; sem esta cópia, "mostrar sinais na página" de uma auditoria já concluída passava a responder
 * "indisponível" para sempre depois de o painel ficar fechado por um tempo. Só identidades opacas (aba,
 * janela, documento, resumo HMAC do endereço) — nunca o endereço em si.
 */
export const PAGE_MARKER_ORIGIN_SESSION_KEY = 'audita:page-marker-origin:v1';

/** Session-local provenance only: never grants capture or evidence authority. */
export function createPageMarkerOriginCache(raw) {
  const options = exactData(raw, ['now', 'sessionArea']) ?? exactData(raw, ['now']);
  if (!options || typeof options.now !== 'function') throw new TypeError('PAGE_MARKER_ORIGIN_CACHE_INVALID');
  const now = options.now;
  const sessionArea = options.sessionArea && typeof options.sessionArea.get === 'function' &&
    typeof options.sessionArea.set === 'function' ? options.sessionArea : null;
  const records = new Map();
  let persistTail = Promise.resolve();

  function readNow() {
    try {
      const value = now();
      return nonnegativeInteger(value) ? value : null;
    } catch {
      return null;
    }
  }

  // Gravações em fila e sempre do estado inteiro: a última vence, e nenhuma volta atrás de outra.
  function persist() {
    if (!sessionArea) return;
    const snapshot = [...records.values()].map(record => ({ ...record }));
    persistTail = persistTail
      .then(() => sessionArea.set({ [PAGE_MARKER_ORIGIN_SESSION_KEY]: snapshot }))
      .catch(() => { /* procedência é opcional: a falha só volta ao comportamento sem cópia */ });
  }

  /** Recupera as procedências gravadas antes de o worker dormir. Nunca lança. */
  async function hydrate() {
    if (!sessionArea) return 0;
    let stored;
    try {
      const envelope = await sessionArea.get(PAGE_MARKER_ORIGIN_SESSION_KEY);
      stored = envelope?.[PAGE_MARKER_ORIGIN_SESSION_KEY];
    } catch { return 0; }
    if (!Array.isArray(stored)) return 0;
    const time = readNow();
    if (time === null) return 0;
    let restored = 0;
    for (const value of stored.slice(0, CAPACITY)) {
      const record = exactData(value, KEYS);
      if (!validOrigin(record) || record.createdAt > time || record.expiresAt <= time || records.has(record.auditId)) continue;
      if (records.size >= CAPACITY) break;
      records.set(record.auditId, Object.freeze(record));
      restored += 1;
    }
    return restored;
  }

  function purgeExpired(time) {
    let changed = false;
    for (const [auditId, record] of records) {
      if (record.expiresAt <= time) changed = records.delete(auditId) || changed;
    }
    return changed;
  }

  function register(rawRecord) {
    const record = exactData(rawRecord, KEYS);
    if (!validOrigin(record)) return false;
    const time = readNow();
    if (time === null || record.createdAt > time || record.expiresAt <= time) return false;
    const purged = purgeExpired(time);
    const previous = records.get(record.auditId);
    if (previous) {
      if (purged) persist();
      return KEYS.every(key => previous[key] === record[key]);
    }
    if (records.size >= CAPACITY) {
      let oldest = null;
      for (const candidate of records.values()) {
        if (oldest === null || candidate.createdAt < oldest.createdAt) oldest = candidate;
      }
      records.delete(oldest.auditId);
    }
    records.set(record.auditId, Object.freeze(record));
    persist();
    return true;
  }

  function get(auditId) {
    if (!validId(auditId)) return null;
    const time = readNow();
    if (time === null) return null;
    purgeExpired(time);
    const record = records.get(auditId);
    return record && record.createdAt <= time ? Object.freeze({ ...record }) : null;
  }

  function clearAudit(auditId) {
    if (!validId(auditId)) return false;
    const removed = records.delete(auditId);
    if (removed) persist();
    return removed;
  }

  function clearTab(tabId) {
    if (!nonnegativeInteger(tabId)) return 0;
    let count = 0;
    for (const [auditId, record] of records) {
      if (record.tabId === tabId && records.delete(auditId)) count += 1;
    }
    if (count > 0) persist();
    return count;
  }

  /** Para testes e para quem precisa esperar a cópia gravada (nunca rejeita). */
  function flush() { return persistTail; }

  return Object.freeze({ register, get, clearAudit, clearTab, hydrate, flush });
}
