import { contextBridge, ipcRenderer } from 'electron';

// IPC channel constants inlined directly because Electron's sandboxed
// preload scripts cannot require/import relative modules.
const IPC = {
  CAPTURE_FULLSCREEN: 'capture:fullscreen',
  CAPTURE_REGION_START: 'capture:region:start',
  CAPTURE_WINDOW: 'capture:window',
  GET_SOURCES: 'capture:get-sources',
  VIDEO_START: 'video:start',
  VIDEO_STOP: 'video:stop',
  VIDEO_PAUSE: 'video:pause',
  VIDEO_CHUNK: 'video:chunk',
  VIDEO_STATE: 'video:state',
  SCROLL_START: 'scroll:start',
  SCROLL_FRAME: 'scroll:frame',
  SCROLL_DONE: 'scroll:done',
  SCHEDULE_CREATE: 'schedule:create',
  SCHEDULE_CANCEL: 'schedule:cancel',
  SCHEDULE_TRIGGER: 'schedule:trigger',
  SCHEDULE_COUNTDOWN: 'schedule:countdown',
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  HISTORY_GET: 'history:get',
  OPEN_ANNOTATOR: 'annotator:open',
  SAVE_ANNOTATED: 'annotator:save',
  READ_IMAGE: 'image:read',
  GET_DISK_SPACE: 'system:disk-space',
  SHOW_MAIN_WINDOW: 'window:show-main',
  MINIMIZE_TO_TRAY: 'window:minimize-tray',
  CLOSE_APP: 'window:close',
} as const;

const electronAPI = {
  // Screenshot
  captureFullscreen: (sourceId?: string) => ipcRenderer.invoke(IPC.CAPTURE_FULLSCREEN, sourceId),
  captureRegionStart: () => ipcRenderer.invoke(IPC.CAPTURE_REGION_START),
  captureRegion: (rect: { x: number; y: number; width: number; height: number }) =>
    ipcRenderer.invoke('capture:region', rect),
  captureWindow: (sourceId: string) => ipcRenderer.invoke(IPC.CAPTURE_WINDOW, sourceId),
  getSources: () => ipcRenderer.invoke(IPC.GET_SOURCES),
  getRegionDisplayData: (displayIndex: number): Promise<{ dataUrl: string; offsetX: number; offsetY: number } | null> =>
    ipcRenderer.invoke('region:get-display-data', displayIndex),

  // Video
  videoStart: (config: { sourceId: string; resolution: string; bitrate: number; fps: number; hasAudio: boolean; maxDuration: number }) =>
    ipcRenderer.invoke(IPC.VIDEO_START, config),
  videoStop: () => ipcRenderer.invoke(IPC.VIDEO_STOP),
  videoPause: () => ipcRenderer.invoke(IPC.VIDEO_PAUSE),
  videoWriteChunk: (chunk: ArrayBuffer) => ipcRenderer.invoke(IPC.VIDEO_CHUNK, chunk),
  onVideoState: (callback: (state: any) => void) => {
    const handler = (_event: any, state: any) => callback(state);
    ipcRenderer.on(IPC.VIDEO_STATE, handler);
    return () => { ipcRenderer.removeListener(IPC.VIDEO_STATE, handler); };
  },

  // Scroll capture
  scrollStart: (sourceId: string) => ipcRenderer.invoke(IPC.SCROLL_START, sourceId),
  scrollSendFrame: (frameData: ArrayBuffer) => ipcRenderer.invoke(IPC.SCROLL_FRAME, frameData),
  scrollSimulate: () => ipcRenderer.invoke('scroll:simulate'),
  scrollDone: () => ipcRenderer.invoke(IPC.SCROLL_DONE),

  // Schedule
  scheduleCreate: (task: any) => ipcRenderer.invoke(IPC.SCHEDULE_CREATE, task),
  scheduleCancel: (taskId: string) => ipcRenderer.invoke(IPC.SCHEDULE_CANCEL, taskId),
  onScheduleTrigger: (callback: (task: any) => void) => {
    const handler = (_event: any, task: any) => callback(task);
    ipcRenderer.on(IPC.SCHEDULE_TRIGGER, handler);
    return () => { ipcRenderer.removeListener(IPC.SCHEDULE_TRIGGER, handler); };
  },
  onScheduleCountdown: (callback: (data: { taskId: string; remaining: number }) => void) => {
    const handler = (_event: any, data: any) => callback(data);
    ipcRenderer.on(IPC.SCHEDULE_COUNTDOWN, handler);
    return () => { ipcRenderer.removeListener(IPC.SCHEDULE_COUNTDOWN, handler); };
  },

  // Settings
  getSettings: (): Promise<any> => ipcRenderer.invoke(IPC.SETTINGS_GET),
  setSettings: (settings: any) => ipcRenderer.invoke(IPC.SETTINGS_SET, settings),

  // History
  getHistory: (): Promise<any[]> => ipcRenderer.invoke(IPC.HISTORY_GET),
  deleteHistory: (id: string, deleteFile: boolean) => ipcRenderer.invoke('history:delete', id, deleteFile),

  // Annotator
  openAnnotator: (imagePath: string) => ipcRenderer.invoke(IPC.OPEN_ANNOTATOR, imagePath),
  saveAnnotated: (imagePath: string, dataUrl: string) => ipcRenderer.invoke(IPC.SAVE_ANNOTATED, imagePath, dataUrl),
  readImage: (imagePath: string): Promise<string | null> => ipcRenderer.invoke(IPC.READ_IMAGE, imagePath),

  // System
  getDiskSpace: (path: string) => ipcRenderer.invoke(IPC.GET_DISK_SPACE, path),
  getAppVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),

  // Window
  showMainWindow: () => ipcRenderer.invoke(IPC.SHOW_MAIN_WINDOW),
  minimizeToTray: () => ipcRenderer.invoke(IPC.MINIMIZE_TO_TRAY),
  maximizeToggle: (): Promise<boolean> => ipcRenderer.invoke('window:maximize-toggle'),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),
  closeApp: () => ipcRenderer.invoke(IPC.CLOSE_APP),

  // Generic event listener
  on: (channel: string, callback: (...args: any[]) => void) => {
    const handler = (_event: any, ...args: any[]) => callback(...args);
    ipcRenderer.on(channel, handler);
    return () => { ipcRenderer.removeListener(channel, handler); };
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

export type ElectronAPI = typeof electronAPI;
