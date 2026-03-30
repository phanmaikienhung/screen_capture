import { Tray, Menu, nativeImage, app } from 'electron';
import path from 'path';
import { createMainWindow } from './windows';
import { triggerCapture } from './hotkeys';

let tray: Tray | null = null;

export function setupTray(): void {
  // Don't create duplicate trays
  if (tray) return;

  // Create a simple 16x16 tray icon
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'tray-icon.png');
  let icon: Electron.NativeImage;

  try {
    icon = nativeImage.createFromPath(iconPath);
  } catch {
    // Fallback: create a simple icon
    icon = nativeImage.createEmpty();
  }

  if (icon.isEmpty()) {
    icon = createScreenshotIcon(16);
  }

  tray = new Tray(icon);
  tray.setToolTip('ScreenSnap');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open ScreenSnap',
      click: () => createMainWindow(),
    },
    { type: 'separator' },
    {
      label: 'Region Screenshot',
      accelerator: 'Ctrl+Shift+S',
      click: () => triggerCapture('region'),
    },
    {
      label: 'Fullscreen Screenshot',
      accelerator: 'Ctrl+Shift+F',
      click: () => triggerCapture('fullscreen'),
    },
    {
      label: 'Window Screenshot',
      accelerator: 'Ctrl+Shift+W',
      click: () => triggerCapture('window'),
    },
    { type: 'separator' },
    {
      label: 'Start Video Recording',
      accelerator: 'Ctrl+Shift+V',
      click: () => triggerCapture('video'),
    },
    {
      label: 'Scrolling Capture',
      accelerator: 'Ctrl+Shift+C',
      click: () => triggerCapture('scroll'),
    },
    {
      label: 'Schedule Capture',
      accelerator: 'Ctrl+Shift+T',
      click: () => triggerCapture('schedule'),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    createMainWindow();
  });
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

export function getTray(): Tray | null {
  return tray;
}

/**
 * Creates a screenshot/camera icon programmatically.
 * Draws a camera shape: rounded body with a lens circle and viewfinder bump.
 */
function createScreenshotIcon(size: number): Electron.NativeImage {
  const buf = Buffer.alloc(size * size * 4, 0); // transparent

  function setPixel(x: number, y: number, r: number, g: number, b: number, a: number) {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const i = (y * size + x) * 4;
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = a;
  }

  function fillRect(x1: number, y1: number, x2: number, y2: number, r: number, g: number, b: number) {
    for (let y = y1; y <= y2; y++)
      for (let x = x1; x <= x2; x++)
        setPixel(x, y, r, g, b, 255);
  }

  function fillCircle(cx: number, cy: number, radius: number, r: number, g: number, b: number) {
    for (let y = -radius; y <= radius; y++)
      for (let x = -radius; x <= radius; x++)
        if (x * x + y * y <= radius * radius)
          setPixel(cx + x, cy + y, r, g, b, 255);
  }

  // Camera body - blue-gray (#3B82F6)
  fillRect(1, 5, 14, 13, 59, 130, 246);

  // Rounded corners (remove sharp corners)
  setPixel(1, 5, 0, 0, 0, 0);
  setPixel(14, 5, 0, 0, 0, 0);
  setPixel(1, 13, 0, 0, 0, 0);
  setPixel(14, 13, 0, 0, 0, 0);

  // Viewfinder bump on top
  fillRect(5, 3, 10, 5, 59, 130, 246);

  // Lens - white circle
  fillCircle(8, 9, 3, 255, 255, 255);

  // Lens inner - dark
  fillCircle(8, 9, 1, 30, 58, 138);

  // Flash indicator - small white dot top-right
  setPixel(12, 6, 255, 255, 255, 255);
  setPixel(13, 6, 255, 255, 255, 255);

  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

export { createScreenshotIcon };
