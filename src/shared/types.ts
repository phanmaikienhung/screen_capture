export type CaptureType = 'screenshot' | 'video' | 'scrolling';
export type CaptureMode = 'region' | 'fullscreen' | 'window';
export type ImageFormat = 'png' | 'jpg' | 'bmp';
export type VideoFormat = 'webm';
export type VideoResolution = 'native' | '4k' | '1080p' | '720p';
export type ScheduleMode = 'delay' | 'at' | 'recurring';
export type AnnotationTool = 'select' | 'arrow' | 'rectangle' | 'circle' | 'text' | 'highlight' | 'freehand' | 'line' | 'step';

export interface CaptureRecord {
  id: string;
  type: CaptureType;
  filePath: string;
  thumbnail: string;
  timestamp: number;
  width: number;
  height: number;
}

export interface AppSettings {
  savePath: string;
  imageFormat: ImageFormat;
  imageQuality: number;
  autoSave: boolean;
  copyToClipboard: boolean;
  videoFps: number;
  videoFormat: VideoFormat;
  videoResolution: VideoResolution;
  videoBitrate: number;
  videoChunkInterval: number;
  videoMaxDuration: number;
  showTray: boolean;
  theme: 'dark' | 'light';
  hotkeys: HotkeyConfig;
}

export interface HotkeyConfig {
  regionScreenshot: string;
  fullScreenshot: string;
  windowScreenshot: string;
  videoRecord: string;
  scrollCapture: string;
  scheduledCapture: string;
}

export interface ScheduledTask {
  id: string;
  captureType: 'screenshot' | 'video';
  captureMode: CaptureMode;
  scheduleMode: ScheduleMode;
  delaySeconds: number;
  scheduledTime: string;
  intervalMinutes: number;
  autoStopMinutes: number;
  isActive: boolean;
}

export interface ScreenSource {
  id: string;
  name: string;
  thumbnailDataUrl: string;
  isScreen: boolean;
}

export interface RecordingState {
  isRecording: boolean;
  isPaused: boolean;
  duration: number;
  maxDuration: number;
  resolution: string;
  bitrate: number;
  hasAudio: boolean;
}

export interface AnnotationShape {
  id: string;
  tool: AnnotationTool;
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
  text?: string;
  fontSize?: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  savePath: '',
  imageFormat: 'png',
  imageQuality: 100,
  autoSave: true,
  copyToClipboard: true,
  videoFps: 30,
  videoFormat: 'webm',
  videoResolution: 'native',
  videoBitrate: 8000,
  videoChunkInterval: 1000,
  videoMaxDuration: 0,
  showTray: true,
  theme: 'dark',
  hotkeys: {
    regionScreenshot: 'CommandOrControl+Shift+S',
    fullScreenshot: 'CommandOrControl+Shift+F',
    windowScreenshot: 'CommandOrControl+Shift+W',
    videoRecord: 'CommandOrControl+Shift+V',
    scrollCapture: 'CommandOrControl+Shift+C',
    scheduledCapture: 'CommandOrControl+Shift+T',
  },
};

export const IPC_CHANNELS = {
  CAPTURE_FULLSCREEN: 'capture:fullscreen',
  CAPTURE_REGION: 'capture:region',
  CAPTURE_WINDOW: 'capture:window',
  CAPTURE_REGION_START: 'capture:region:start',
  CAPTURE_REGION_RESULT: 'capture:region:result',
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
  HISTORY_ADD: 'history:add',
  HISTORY_DELETE: 'history:delete',
  OPEN_ANNOTATOR: 'annotator:open',
  SAVE_ANNOTATED: 'annotator:save',
  READ_IMAGE: 'image:read',
  GET_DISK_SPACE: 'system:disk-space',
  SHOW_MAIN_WINDOW: 'window:show-main',
  MINIMIZE_TO_TRAY: 'window:minimize-tray',
  CLOSE_APP: 'window:close',
} as const;
