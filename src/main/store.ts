import ElectronStore from 'electron-store';
import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import type { AppSettings, CaptureRecord } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';

interface StoreSchema {
  settings: AppSettings;
  history: CaptureRecord[];
}

let store: ElectronStore<StoreSchema>;

function getStore(): ElectronStore<StoreSchema> {
  if (!store) {
    store = new ElectronStore<StoreSchema>({
      defaults: {
        settings: {
          ...DEFAULT_SETTINGS,
          savePath: path.join(app.getPath('pictures'), 'ScreenSnap'),
        },
        history: [],
      },
    });
  }
  return store;
}

export function getSettings(): AppSettings {
  return getStore().get('settings');
}

export function setSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const updated = { ...current, ...partial };
  getStore().set('settings', updated);
  return updated;
}

export function getHistory(): CaptureRecord[] {
  return getStore().get('history');
}

export function addHistory(record: CaptureRecord): void {
  const history = getHistory();
  history.unshift(record);
  // Keep last 100 entries
  if (history.length > 100) {
    history.length = 100;
  }
  getStore().set('history', history);
}

export function deleteHistory(id: string, deleteFile: boolean): boolean {
  const history = getHistory();
  const idx = history.findIndex(r => r.id === id);
  if (idx === -1) return false;

  if (deleteFile) {
    try {
      if (fs.existsSync(history[idx].filePath)) {
        fs.unlinkSync(history[idx].filePath);
      }
    } catch { /* ignore file deletion errors */ }
  }

  history.splice(idx, 1);
  getStore().set('history', history);
  return true;
}
