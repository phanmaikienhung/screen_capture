import { BrowserWindow, screen, app, desktopCapturer } from 'electron';
import path from 'path';
import { getSettings } from './store';
import { createScreenshotIcon } from './tray';

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

export function setIsQuitting(value: boolean): void {
  isQuitting = value;
}
let regionWindows: BrowserWindow[] = [];
let pendingScreenshot: Electron.NativeImage | null = null;

// Per-display data for region overlay windows
interface RegionDisplayData {
  dataUrl: string;
  offsetX: number;  // display offset in virtual screen coords (relative to top-left of all monitors)
  offsetY: number;
}
let pendingRegionDisplays: RegionDisplayData[] = [];

function getPreloadPath(): string {
  return path.join(__dirname, '..', 'preload', 'index.js');
}

function getRendererUrl(hash?: string): string {
  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    return process.env.VITE_DEV_SERVER_URL + (hash ? '#' + hash : '');
  }
  return 'app://renderer/index.html' + (hash ? '#' + hash : '');
}

export function createMainWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }

  mainWindow = new BrowserWindow({
    width: 520,
    height: 600,
    minWidth: 420,
    minHeight: 500,
    icon: createScreenshotIcon(32),
    frame: false,
    resizable: true,
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Grant media permissions for desktop capture (getUserMedia with chromeMediaSource)
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(true);
  });
  mainWindow.webContents.session.setPermissionCheckHandler(() => {
    return true;
  });

  mainWindow.loadURL(getRendererUrl());

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      const settings = getSettings();
      if (settings.showTray) {
        e.preventDefault();
        mainWindow?.hide();
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

export async function createRegionWindows(): Promise<void> {
  // Close any existing region windows
  closeRegionWindows();

  // Hide main window first so it's not in the screenshot
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }

  // Small delay to let the main window hide
  await new Promise((resolve) => setTimeout(resolve, 300));

  // Get all displays
  const displays = screen.getAllDisplays();

  // Calculate virtual screen offset
  let minX = Infinity, minY = Infinity;
  for (const d of displays) {
    minX = Math.min(minX, d.bounds.x);
    minY = Math.min(minY, d.bounds.y);
  }

  // Capture all screens
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 3840, height: 2160 },
  });

  // Match sources to displays
  const matchedSources: (Electron.DesktopCapturerSource | null)[] = [];
  const usedSourceIndices = new Set<number>();

  for (const display of displays) {
    let matched: Electron.DesktopCapturerSource | null = null;

    // Try display_id match
    const byId = sources.findIndex(s => s.display_id === String(display.id));
    if (byId >= 0 && !usedSourceIndices.has(byId)) {
      matched = sources[byId];
      usedSourceIndices.add(byId);
    }

    // Try source id pattern match
    if (!matched) {
      const bySrcId = sources.findIndex((s, idx) =>
        !usedSourceIndices.has(idx) && (
          s.id === `screen:${display.id}:0` ||
          s.id.includes(`:${display.id}:`)
        )
      );
      if (bySrcId >= 0) {
        matched = sources[bySrcId];
        usedSourceIndices.add(bySrcId);
      }
    }

    matchedSources.push(matched);
  }

  // If ID-based matching failed for any display, use index-based fallback
  const hasUnmatched = matchedSources.some(s => s === null);
  if (hasUnmatched) {
    matchedSources.length = 0;
    for (let i = 0; i < displays.length; i++) {
      matchedSources.push(i < sources.length ? sources[i] : null);
    }
  }

  // Build per-display data and create windows
  pendingRegionDisplays = [];

  for (let i = 0; i < displays.length; i++) {
    const display = displays[i];
    const source = matchedSources[i];
    if (!source) continue;

    // Send at full captured resolution for sharpness (renderer scales via canvas DPR)
    pendingRegionDisplays.push({
      dataUrl: source.thumbnail.toDataURL(),
      offsetX: display.bounds.x - minX,
      offsetY: display.bounds.y - minY,
    });

    // Create a fullscreen window on this display
    const win = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      frame: false,
      transparent: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      fullscreen: false,
      webPreferences: {
        preload: getPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    // Pass display index via URL hash parameter
    win.loadURL(getRendererUrl(`/region-select?idx=${i}`));
    win.setAlwaysOnTop(true, 'screen-saver');

    win.on('closed', () => {
      regionWindows = regionWindows.filter(w => w !== win);
    });

    regionWindows.push(win);
  }
}

export function getRegionDisplayData(index: number): RegionDisplayData | null {
  return pendingRegionDisplays[index] || null;
}

export function getPendingScreenshot(): Electron.NativeImage | null {
  return pendingScreenshot;
}

export function setPendingScreenshot(img: Electron.NativeImage | null): void {
  pendingScreenshot = img;
}

export function clearPendingScreenshot(): void {
  pendingScreenshot = null;
}

export function closeRegionWindows(): void {
  for (const win of regionWindows) {
    if (!win.isDestroyed()) {
      win.close();
    }
  }
  regionWindows = [];
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}
