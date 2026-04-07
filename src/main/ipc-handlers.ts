import { ipcMain, BrowserWindow, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import { IPC_CHANNELS } from '../shared/types';
import type { AppSettings, ScheduledTask } from '../shared/types';
import { getSettings, setSettings, getHistory, addHistory, deleteHistory } from './store';
import { captureFullscreen, captureWindowById, getSources } from './capture/screenshot';
import { startVideoFile, writeVideoChunk, stopVideoFile, checkDiskSpace } from './capture/video-writer';
import { startScrollCapture, addScrollFrame, finishScrollCapture, simulateScrollDown, cleanupScroll } from './capture/scroll-capture';
import { createScheduledTask, cancelScheduledTask } from './scheduler';
import { getMainWindow, createMainWindow, closeRegionWindows, getRegionDisplayData } from './windows';
import { unregisterHotkeys, registerHotkeys } from './hotkeys';
import { captureRegionFromDisplays } from './capture/screenshot';

export function setupIpcHandlers(): void {
  // Screenshot handlers
  ipcMain.handle(IPC_CHANNELS.CAPTURE_FULLSCREEN, async (_event, sourceId?: string) => {
    // Hide main window so it's not captured
    const mainWin = getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) mainWin.hide();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const result = await captureFullscreen(sourceId);
    if (mainWin && !mainWin.isDestroyed()) mainWin.show();
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.CAPTURE_REGION_START, async () => {
    const { createRegionWindows } = await import('./windows');
    await createRegionWindows();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.CAPTURE_REGION, async (_event, rect: { x: number; y: number; width: number; height: number }) => {
    closeRegionWindows();
    // Small delay to let overlay close
    await new Promise((resolve) => setTimeout(resolve, 100));
    // Capture the region from the correct display(s)
    const result = await captureRegionFromDisplays(rect);
    // Show main window again
    const mainWin = getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.show();
    }
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.CAPTURE_WINDOW, async (_event, sourceId: string) => {
    return await captureWindowById(sourceId);
  });

  // Region display data handler (renderer requests its display's data)
  ipcMain.handle('region:get-display-data', async (_event, displayIndex: number) => {
    return getRegionDisplayData(displayIndex);
  });

  ipcMain.handle(IPC_CHANNELS.GET_SOURCES, async () => {
    return await getSources();
  });

  // Video handlers
  ipcMain.handle(IPC_CHANNELS.VIDEO_START, async (_event, config: any) => {
    const filePath = startVideoFile();
    return { filePath };
  });

  ipcMain.handle(IPC_CHANNELS.VIDEO_CHUNK, async (_event, chunk: ArrayBuffer) => {
    writeVideoChunk(Buffer.from(chunk));
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.VIDEO_STOP, async () => {
    const filePath = stopVideoFile();
    return { filePath };
  });

  // Scroll capture handlers
  ipcMain.handle(IPC_CHANNELS.SCROLL_START, async (_event, sourceId: string) => {
    await startScrollCapture(sourceId);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SCROLL_FRAME, async (_event, frameData: ArrayBuffer) => {
    const result = addScrollFrame(Buffer.from(frameData));
    return result; // { isNew: boolean }
  });

  ipcMain.handle('scroll:simulate', async () => {
    await simulateScrollDown();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SCROLL_DONE, async () => {
    cleanupScroll();
    return await finishScrollCapture();
  });

  // Schedule handlers
  ipcMain.handle(IPC_CHANNELS.SCHEDULE_CREATE, async (_event, task: ScheduledTask) => {
    createScheduledTask(task);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SCHEDULE_CANCEL, async (_event, taskId: string) => {
    cancelScheduledTask(taskId);
    return true;
  });

  // Settings handlers
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
    return getSettings();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, async (_event, partial: Partial<AppSettings>) => {
    const result = setSettings(partial);
    // Re-register hotkeys if they changed
    if (partial.hotkeys) {
      unregisterHotkeys();
      registerHotkeys();
    }
    return result;
  });

  // History handlers
  ipcMain.handle(IPC_CHANNELS.HISTORY_GET, async () => {
    return getHistory();
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE, async (_event, id: string, deleteFile: boolean) => {
    return deleteHistory(id, deleteFile);
  });

  // Annotator handlers
  ipcMain.handle(IPC_CHANNELS.OPEN_ANNOTATOR, async (_event, imagePath: string) => {
    const mainWin = getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('navigate', `/annotate?path=${encodeURIComponent(imagePath)}`);
    }
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_ANNOTATED, async (_event, imagePath: string, dataUrl: string) => {
    const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(imagePath, buffer);
    return true;
  });

  // Read image as data URL (for renderer to display local files)
  ipcMain.handle(IPC_CHANNELS.READ_IMAGE, async (_event, imagePath: string) => {
    try {
      const buffer = fs.readFileSync(imagePath);
      const ext = path.extname(imagePath).toLowerCase();
      let mime = 'image/png';
      if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg';
      else if (ext === '.bmp') mime = 'image/bmp';
      else if (ext === '.gif') mime = 'image/gif';
      else if (ext === '.webp') mime = 'image/webp';
      return `data:${mime};base64,${buffer.toString('base64')}`;
    } catch {
      return null;
    }
  });

  // System handlers
  ipcMain.handle(IPC_CHANNELS.GET_DISK_SPACE, async (_event, targetPath: string) => {
    return await checkDiskSpace(targetPath);
  });

  // Window handlers
  ipcMain.handle(IPC_CHANNELS.SHOW_MAIN_WINDOW, async () => {
    createMainWindow();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.MINIMIZE_TO_TRAY, async () => {
    const mainWin = getMainWindow();
    if (mainWin) mainWin.hide();
    return true;
  });

  ipcMain.handle('window:maximize-toggle', async () => {
    const mainWin = getMainWindow();
    if (mainWin) {
      if (mainWin.isMaximized()) {
        mainWin.unmaximize();
      } else {
        mainWin.maximize();
      }
      return mainWin.isMaximized();
    }
    return false;
  });

  ipcMain.handle('window:is-maximized', async () => {
    const mainWin = getMainWindow();
    return mainWin ? mainWin.isMaximized() : false;
  });

  ipcMain.handle(IPC_CHANNELS.CLOSE_APP, async () => {
    const { app } = await import('electron');
    app.quit();
    return true;
  });

  ipcMain.handle('app:get-version', async () => {
    const { app } = await import('electron');
    return app.getVersion();
  });
}
