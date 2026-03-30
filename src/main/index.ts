import { app, protocol, net } from 'electron';
import fs from 'fs';
import path from 'path';
import url from 'url';
import { createMainWindow, setIsQuitting } from './windows';
import { setupTray, destroyTray } from './tray';
import { registerHotkeys, unregisterHotkeys } from './hotkeys';
import { setupIpcHandlers } from './ipc-handlers';
import { getSettings } from './store';

// Register custom protocol for serving renderer files with proper MIME types
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
]);

// Ensure save directory exists
function ensureSaveDir(): void {
  const settings = getSettings();
  if (!fs.existsSync(settings.savePath)) {
    fs.mkdirSync(settings.savePath, { recursive: true });
  }
}

app.whenReady().then(() => {
  // Handle app:// protocol - serve renderer files
  const rendererDir = path.join(__dirname, '..', 'renderer');
  protocol.handle('app', (request) => {
    let filePath = new URL(request.url).pathname;
    // On Windows, remove leading slash from /C:/...
    if (process.platform === 'win32' && filePath.startsWith('/')) {
      filePath = filePath.substring(1);
    }
    const fullPath = path.join(rendererDir, filePath);
    return net.fetch(url.pathToFileURL(fullPath).href);
  });

  ensureSaveDir();
  createMainWindow();
  setupTray();
  registerHotkeys();
  setupIpcHandlers();
});

app.on('window-all-closed', () => {
  const settings = getSettings();
  if (!settings.showTray) {
    app.quit();
  }
});

app.on('before-quit', () => {
  setIsQuitting(true);
});

app.on('will-quit', () => {
  destroyTray();
  unregisterHotkeys();
});

app.on('activate', () => {
  createMainWindow();
});
