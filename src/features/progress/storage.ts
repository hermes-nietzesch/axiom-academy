import { openDB, type IDBPDatabase } from 'idb';
import {
  AxiomProgressStateSchema,
  createInitialProgressState,
} from './schema';
import type { AxiomProgressState } from './types';

export const LOCAL_STORAGE_KEY = 'axiom_progress_v1';
const IDB_NAME = 'axiom_academy_v1';
const IDB_STORE = 'progress';
const IDB_KEY = 'learner';

async function getDb(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    return await openDB(IDB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      },
    });
  } catch {
    return null;
  }
}

export function loadProgressSync(): AxiomProgressState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createInitialProgressState();
    const parsed = AxiomProgressStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    /* fall back cleanly */
  }
  return createInitialProgressState();
}

export async function loadProgress(): Promise<AxiomProgressState> {
  const db = await getDb();
  if (db) {
    try {
      const stored = await db.get(IDB_STORE, IDB_KEY);
      if (stored) {
        const parsed = AxiomProgressStateSchema.safeParse(stored);
        if (parsed.success) {
          saveToLocalStorageMirror(parsed.data);
          return parsed.data;
        }
      }
    } catch {
      /* fall through to localStorage */
    }
  }
  return loadProgressSync();
}

function saveToLocalStorageMirror(state: AxiomProgressState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota errors */
  }
}

export async function saveProgress(state: AxiomProgressState): Promise<void> {
  saveToLocalStorageMirror(state);
  const db = await getDb();
  if (db) {
    try {
      await db.put(IDB_STORE, state, IDB_KEY);
    } catch {
      /* mirror already persisted */
    }
  }
}

export async function clearAllStoredProgress(): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    /* ignore */
  }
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
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid AXIOM progress export file.' };
  }

  const parsed = AxiomProgressStateSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: `Schema validation failed${first ? ` at ${first.path.join('.')}: ${first.message}` : '.'}`,
    };
  }

  return { ok: true, state: parsed.data };
}
