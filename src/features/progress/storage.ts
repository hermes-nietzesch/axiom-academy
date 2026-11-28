import { openDB, type IDBPDatabase } from 'idb';
import {
  createInitialProgressState,
  migrateV1ToV2,
} from './schema';
import type {
  AxiomProgressState,
  QuarantinedProgressRecord,
} from './types';

export const LOCAL_STORAGE_KEY = 'axiom_progress_v2';
export const LEGACY_LOCAL_STORAGE_KEY = 'axiom_progress_v1';
export const QUARANTINE_STORAGE_KEY = 'axiom_progress_quarantine_v2';

const IDB_NAME = 'axiom_academy_v1';
const IDB_STORE = 'progress';
const IDB_KEY = 'learner';

let cachedDbPromise: Promise<IDBPDatabase | null> | null = null;
let writeQueue: Promise<SaveProgressResult> = Promise.resolve({ ok: true, error: null });

export interface SaveProgressResult {
  ok: boolean;
  error: string | null;
}

export interface LoadProgressDetailedResult {
  state: AxiomProgressState;
  quarantined: QuarantinedProgressRecord | null;
  storageError: string | null;
}

/**
 * Resets cached IndexedDB connection and write queue (primarily for unit tests).
 */
export function resetStorageCacheForTesting(): void {
  cachedDbPromise = null;
  writeQueue = Promise.resolve({ ok: true, error: null });
}

async function getDb(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  if (!cachedDbPromise) {
    cachedDbPromise = openDB(IDB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      },
    })
      .then((db) => {
        db.onclose = () => {
          cachedDbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          cachedDbPromise = null;
        };
        return db;
      })
      .catch(() => {
        cachedDbPromise = null;
        return null;
      });
  }
  return cachedDbPromise;
}

function safeLocalStorageGet(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key: string, value: string): SaveProgressResult {
  if (typeof localStorage === 'undefined') return { ok: true, error: null };
  try {
    localStorage.setItem(key, value);
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to write to localStorage.',
    };
  }
}

function safeLocalStorageRemove(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function getQuarantinedProgress(): QuarantinedProgressRecord | null {
  const raw = safeLocalStorageGet(QUARANTINE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<QuarantinedProgressRecord>;
    if (
      parsed &&
      typeof parsed.raw === 'string' &&
      typeof parsed.error === 'string' &&
      typeof parsed.timestamp === 'string' &&
      (parsed.source === 'localStorage' || parsed.source === 'indexedDB')
    ) {
      return parsed as QuarantinedProgressRecord;
    }
  } catch {
    /* ignore invalid quarantine metadata */
  }
  return null;
}

export function clearQuarantinedProgress(): void {
  safeLocalStorageRemove(QUARANTINE_STORAGE_KEY);
}

function quarantineRawPayload(
  rawPayload: unknown,
  source: 'localStorage' | 'indexedDB',
  errorMessage: string,
): QuarantinedProgressRecord {
  let serialized: string;
  if (typeof rawPayload === 'string') {
    serialized = rawPayload;
  } else {
    try {
      serialized = JSON.stringify(rawPayload);
    } catch {
      serialized = String(rawPayload);
    }
  }

  const record: QuarantinedProgressRecord = {
    raw: serialized,
    source,
    error: errorMessage,
    timestamp: new Date().toISOString(),
  };
  safeLocalStorageSet(QUARANTINE_STORAGE_KEY, JSON.stringify(record));
  return record;
}

function parseTimestampMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function readLocalStorageCandidate(): {
  state: AxiomProgressState | null;
  quarantined: QuarantinedProgressRecord | null;
} {
  const keysToTry = [LOCAL_STORAGE_KEY, LEGACY_LOCAL_STORAGE_KEY];
  for (const key of keysToTry) {
    const raw = safeLocalStorageGet(key);
    if (!raw) continue;

    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON in localStorage';
      const quarantined = quarantineRawPayload(raw, 'localStorage', msg);
      safeLocalStorageRemove(key);
      return { state: null, quarantined };
    }

    try {
      const migrated = migrateV1ToV2(decoded);
      return { state: migrated, quarantined: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Schema validation failed in localStorage';
      const quarantined = quarantineRawPayload(raw, 'localStorage', msg);
      safeLocalStorageRemove(key);
      return { state: null, quarantined };
    }
  }

  return { state: null, quarantined: null };
}

export function loadProgressSync(): AxiomProgressState {
  const ls = readLocalStorageCandidate();
  if (ls.state) return ls.state;
  return createInitialProgressState();
}

export async function loadProgressDetailed(): Promise<LoadProgressDetailedResult> {
  const lsCandidate = readLocalStorageCandidate();
  let quarantined: QuarantinedProgressRecord | null =
    lsCandidate.quarantined ?? getQuarantinedProgress();
  let idbState: AxiomProgressState | null = null;
  let storageError: string | null = null;

  const db = await getDb();
  if (db) {
    try {
      const stored = await db.get(IDB_STORE, IDB_KEY);
      if (stored !== undefined && stored !== null) {
        try {
          idbState = migrateV1ToV2(stored);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Corrupt progress payload in IndexedDB';
          quarantined = quarantineRawPayload(stored, 'indexedDB', msg);
          storageError = msg;
        }
      }
    } catch (err) {
      storageError = err instanceof Error ? err.message : 'Failed to read from IndexedDB';
    }
  }

  const lsState = lsCandidate.state;

  // M-4: Compare updatedAt timestamps between IDB and localStorage and load the newest valid snapshot
  if (idbState && lsState) {
    const idbTime = parseTimestampMs(idbState.updatedAt);
    const lsTime = parseTimestampMs(lsState.updatedAt);
    if (lsTime > idbTime) {
      if (db) {
        try {
          await db.put(IDB_STORE, lsState, IDB_KEY);
        } catch {
          /* mirror write error non-fatal on load */
        }
      }
      return { state: lsState, quarantined, storageError };
    }
    safeLocalStorageSet(LOCAL_STORAGE_KEY, JSON.stringify(idbState));
    return { state: idbState, quarantined, storageError };
  }

  if (idbState) {
    safeLocalStorageSet(LOCAL_STORAGE_KEY, JSON.stringify(idbState));
    return { state: idbState, quarantined, storageError };
  }

  if (lsState) {
    if (db) {
      try {
        await db.put(IDB_STORE, lsState, IDB_KEY);
      } catch {
        /* ignore mirror write error on load */
      }
    }
    return { state: lsState, quarantined, storageError };
  }

  return {
    state: createInitialProgressState(),
    quarantined,
    storageError,
  };
}

export async function loadProgress(): Promise<AxiomProgressState> {
  const result = await loadProgressDetailed();
  return result.state;
}

async function persistSnapshot(state: AxiomProgressState): Promise<SaveProgressResult> {
  const errors: string[] = [];

  const lsResult = safeLocalStorageSet(LOCAL_STORAGE_KEY, JSON.stringify(state));
  if (!lsResult.ok && lsResult.error) {
    errors.push(`localStorage: ${lsResult.error}`);
  }

  const db = await getDb();
  if (db) {
    try {
      await db.put(IDB_STORE, state, IDB_KEY);
    } catch (err) {
      errors.push(`IndexedDB: ${err instanceof Error ? err.message : 'write failed'}`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, error: errors.join('; ') };
  }
  return { ok: true, error: null };
}

/**
 * Serializes writes in a FIFO promise queue to prevent out-of-order overwrites.
 */
export function saveProgress(state: AxiomProgressState): Promise<SaveProgressResult> {
  const run = writeQueue.catch(() => ({ ok: true, error: null })).then(() => persistSnapshot(state));
  writeQueue = run;
  return run;
}

export async function clearAllStoredProgress(): Promise<void> {
  safeLocalStorageRemove(LOCAL_STORAGE_KEY);
  safeLocalStorageRemove(LEGACY_LOCAL_STORAGE_KEY);
  clearQuarantinedProgress();
  const db = await getDb();
  if (db) {
    try {
      await db.delete(IDB_STORE, IDB_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function exportProgressJson(state: AxiomProgressState): string {
  return JSON.stringify(state, null, 2);
}

export function parseAndValidateImportJson(raw: string):
  | { ok: true; state: AxiomProgressState }
  | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON syntax. Please select a valid AXIOM progress export file.',
    };
  }

  try {
    const migrated = migrateV1ToV2(json);
    return { ok: true, state: migrated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Schema validation failed for imported progress file.',
    };
  }
}
