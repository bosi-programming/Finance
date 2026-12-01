import Dexie, { type Table } from 'dexie';
import { type StoredRow } from '@/types/budget';

export const KEY = 'current';

export interface SessionRow {
  token: string;
  email: string;
}

export interface SyncRow {
  localUpdatedAt: string | null;
  serverUpdatedAt: string | null;
}

export const db = new Dexie('finance-fe') as Dexie & {
  appState: Table<StoredRow, string>;
  session: Table<SessionRow, string>;
  sync: Table<SyncRow, string>;
};

db.version(1).stores({ appState: '' });
db.version(2).stores({ appState: '', session: '', sync: '' });
