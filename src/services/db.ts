import { createDemoDataset, DEFAULT_DELEGATE_PROFILE } from '../data/demoData';
import {
  CatalogProduct,
  Contact,
  DelegateProfile,
  StockBatch,
  StockMovement,
  VisitDelivery,
} from '../types';

const DB_NAME = 'MedPocketDB';
const DB_VERSION = 1;
const LS_FALLBACK_KEY = 'medpocket_snapshot_v1';
const INIT_FLAG_KEY = 'medpocket_initialized_v1';

export interface AppStateData {
  catalog: CatalogProduct[];
  batches: StockBatch[];
  contacts: Contact[];
  visits: VisitDelivery[];
  movements: StockMovement[];
  profile: DelegateProfile;
}

const STORES = ['catalog', 'batches', 'contacts', 'visits', 'movements', 'settings'] as const;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const storeName of STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erreur ouverture IndexedDB'));
  });
}

async function readStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function writeAllStores(db: IDBDatabase, data: AppStateData): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORES], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    const replaceStore = <T extends { id: string }>(name: string, items: T[]) => {
      const store = tx.objectStore(name);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
    };

    replaceStore('catalog', data.catalog);
    replaceStore('batches', data.batches);
    replaceStore('contacts', data.contacts);
    replaceStore('visits', data.visits);
    replaceStore('movements', data.movements);

    const settingsStore = tx.objectStore('settings');
    settingsStore.clear();
    settingsStore.put({ id: 'profile', ...data.profile });
  });
}

function saveLocalFallback(data: AppStateData): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // Quota exceeded or disabled storage
  }
}

function loadLocalFallback(): AppStateData | null {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppStateData;
  } catch {
    return null;
  }
}

export async function loadAppData(): Promise<AppStateData> {
  const alreadyInitialized = localStorage.getItem(INIT_FLAG_KEY) === '1';

  try {
    const db = await openDatabase();
    const [catalog, batches, contacts, visits, movements, settingsRows] = await Promise.all([
      readStore<CatalogProduct>(db, 'catalog'),
      readStore<StockBatch>(db, 'batches'),
      readStore<Contact>(db, 'contacts'),
      readStore<VisitDelivery>(db, 'visits'),
      readStore<StockMovement>(db, 'movements'),
      readStore<DelegateProfile & { id: string }>(db, 'settings'),
    ]);
    db.close();

    const hasAnyData =
      catalog.length > 0 ||
      batches.length > 0 ||
      contacts.length > 0 ||
      visits.length > 0 ||
      movements.length > 0;

    if (!alreadyInitialized && !hasAnyData) {
      const demo = createDemoDataset();
      await persistAppData(demo);
      localStorage.setItem(INIT_FLAG_KEY, '1');
      return demo;
    }

    const profileRow = settingsRows.find((r) => r.id === 'profile');
    const profile: DelegateProfile = profileRow
      ? {
          delegateName: profileRow.delegateName ?? DEFAULT_DELEGATE_PROFILE.delegateName,
          sector: profileRow.sector ?? DEFAULT_DELEGATE_PROFILE.sector,
          phone: profileRow.phone ?? DEFAULT_DELEGATE_PROFILE.phone,
          supervisorEmail: profileRow.supervisorEmail ?? DEFAULT_DELEGATE_PROFILE.supervisorEmail,
          lowStockThreshold: profileRow.lowStockThreshold ?? 5,
        }
      : DEFAULT_DELEGATE_PROFILE;

    const loaded: AppStateData = {
      catalog,
      batches,
      contacts,
      visits,
      movements,
      profile,
    };
    saveLocalFallback(loaded);
    localStorage.setItem(INIT_FLAG_KEY, '1');
    return loaded;
  } catch {
    const fallback = loadLocalFallback();
    if (fallback) return fallback;
    if (!alreadyInitialized) {
      const demo = createDemoDataset();
      saveLocalFallback(demo);
      localStorage.setItem(INIT_FLAG_KEY, '1');
      return demo;
    }
    return {
      catalog: [],
      batches: [],
      contacts: [],
      visits: [],
      movements: [],
      profile: DEFAULT_DELEGATE_PROFILE,
    };
  }
}

export async function persistAppData(data: AppStateData): Promise<void> {
  saveLocalFallback(data);
  localStorage.setItem(INIT_FLAG_KEY, '1');
  try {
    const db = await openDatabase();
    await writeAllStores(db, data);
    db.close();
  } catch {
    // LocalStorage fallback already saved
  }
}

export async function resetToDemoData(): Promise<AppStateData> {
  const demo = createDemoDataset();
  await persistAppData(demo);
  return demo;
}

export async function clearAllData(keepProfile = true, currentProfile?: DelegateProfile): Promise<AppStateData> {
  const empty: AppStateData = {
    catalog: [],
    batches: [],
    contacts: [],
    visits: [],
    movements: [],
    profile: keepProfile && currentProfile ? currentProfile : DEFAULT_DELEGATE_PROFILE,
  };
  await persistAppData(empty);
  return empty;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
