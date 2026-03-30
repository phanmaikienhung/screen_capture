import { globalShortcut } from 'electron';
import { getSettings } from './store';
import { createMainWindow, createRegionWindows, getMainWindow } from './windows';
import { captureFullscreen, captureWindowById } from './capture/screenshot';
import { IPC_CHANNELS } from '../shared/types';

export type CaptureAction = 'region' | 'fullscreen' | 'window' | 'video' | 'scroll' | 'schedule';

export function triggerCapture(action: CaptureAction): void {
  const mainWin = getMainWindow();

  switch (action) {
    case 'region':
      createRegionWindows();
      break;
    case 'fullscreen':
      captureFullscreen();
      break;
    case 'window':
      // Show source picker in main window
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.show();
        mainWin.webContents.send('navigate', '/window-picker');
      } else {
        const win = createMainWindow();
        win.webContents.once('did-finish-load', () => {
          win.webContents.send('navigate', '/window-picker');
        });
      }
      break;
    case 'video':
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.show();
        mainWin.webContents.send('navigate', '/video');
      } else {
        const win = createMainWindow();
        win.webContents.once('did-finish-load', () => {
          win.webContents.send('navigate', '/video');
        });
      }
      break;
    case 'scroll':
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.show();
        mainWin.webContents.send('navigate', '/scroll');
      } else {
        const win = createMainWindow();
        win.webContents.once('did-finish-load', () => {
          win.webContents.send('navigate', '/scroll');
        });
      }
      break;
    case 'schedule':
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.show();
        mainWin.webContents.send('navigate', '/schedule');
      } else {
        const win = createMainWindow();
        win.webContents.once('did-finish-load', () => {
          win.webContents.send('navigate', '/schedule');
        });
      }
      break;
  }
}

export function registerHotkeys(): void {
  const settings = getSettings();
  const hk = settings.hotkeys;

  const registrations: [string, CaptureAction][] = [
    [hk.regionScreenshot, 'region'],
    [hk.fullScreenshot, 'fullscreen'],
    [hk.windowScreenshot, 'window'],
    [hk.videoRecord, 'video'],
    [hk.scrollCapture, 'scroll'],
    [hk.scheduledCapture, 'schedule'],
  ];

  for (const [accelerator, action] of registrations) {
    try {
      globalShortcut.register(accelerator, () => triggerCapture(action));
    } catch (err) {
      console.warn(`Failed to register hotkey ${accelerator}:`, err);
    }
  }
}

export function unregisterHotkeys(): void {
  globalShortcut.unregisterAll();
}
