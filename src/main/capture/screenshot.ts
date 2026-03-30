import { desktopCapturer, screen, clipboard, nativeImage, BrowserWindow, Notification } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { getSettings } from '../store';
import { addHistory } from '../store';
import type { CaptureRecord, ScreenSource } from '../../shared/types';

export async function getSources(): Promise<ScreenSource[]> {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 320, height: 180 },
  });

  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    thumbnailDataUrl: source.thumbnail.toDataURL(),
    isScreen: source.id.startsWith('screen:'),
  }));
}

export async function captureFullscreen(sourceId?: string): Promise<string | null> {
  const displays = screen.getAllDisplays();

  if (sourceId) {
    // Capture a specific screen by source ID
    const display = displays.find(d => `screen:${d.id}:0` === sourceId)
      || displays.find((_d, i) => `screen:${i}:0` === sourceId);
    const scaleFactor = display?.scaleFactor || 1;
    const size = display?.size || displays[0].size;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(size.width * scaleFactor),
        height: Math.round(size.height * scaleFactor),
      },
    });

    const source = sources.find(s => s.id === sourceId);
    if (!source) return null;
    return await saveScreenshot(source.thumbnail);
  }

  // Default: capture primary display at full resolution
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.size;
  const scaleFactor = primaryDisplay.scaleFactor;

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(width * scaleFactor),
      height: Math.round(height * scaleFactor),
    },
  });

  if (sources.length === 0) return null;
  return await saveScreenshot(sources[0].thumbnail);
}

/**
 * Capture a region across any display.
 * The rect is in logical coordinates relative to the top-left of the
 * overall virtual screen (i.e., the region window's coordinate space).
 */
export async function captureRegionFromDisplays(
  rect: { x: number; y: number; width: number; height: number }
): Promise<string | null> {
  const displays = screen.getAllDisplays();

  // Find the top-left offset of the virtual screen
  let minX = 0, minY = 0;
  for (const d of displays) {
    minX = Math.min(minX, d.bounds.x);
    minY = Math.min(minY, d.bounds.y);
  }

  // Convert rect from overlay coordinates to absolute screen coordinates
  const absRect = {
    x: rect.x + minX,
    y: rect.y + minY,
    width: rect.width,
    height: rect.height,
  };

  // Find which display the center of the selection falls on
  const centerX = absRect.x + absRect.width / 2;
  const centerY = absRect.y + absRect.height / 2;

  let targetDisplay = displays[0];
  for (const d of displays) {
    const b = d.bounds;
    if (centerX >= b.x && centerX < b.x + b.width &&
        centerY >= b.y && centerY < b.y + b.height) {
      targetDisplay = d;
      break;
    }
  }

  const scaleFactor = targetDisplay.scaleFactor;

  // Capture the target display at full native resolution
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(targetDisplay.size.width * scaleFactor),
      height: Math.round(targetDisplay.size.height * scaleFactor),
    },
  });

  // Find the matching source
  let source = sources.find(s => s.display_id === String(targetDisplay.id));
  if (!source) {
    // Fallback: try to find by index
    const idx = displays.indexOf(targetDisplay);
    if (idx >= 0 && idx < sources.length) {
      source = sources[idx];
    }
  }
  if (!source) return null;

  const fullImage = source.thumbnail;

  // Convert the absolute rect to local display coordinates, then to pixels
  const localX = absRect.x - targetDisplay.bounds.x;
  const localY = absRect.y - targetDisplay.bounds.y;

  // Clamp to display bounds
  const cropX = Math.max(0, Math.round(localX * scaleFactor));
  const cropY = Math.max(0, Math.round(localY * scaleFactor));
  const maxW = fullImage.getSize().width - cropX;
  const maxH = fullImage.getSize().height - cropY;
  const cropW = Math.min(Math.round(rect.width * scaleFactor), maxW);
  const cropH = Math.min(Math.round(rect.height * scaleFactor), maxH);

  if (cropW <= 0 || cropH <= 0) return null;

  const cropped = fullImage.crop({
    x: cropX,
    y: cropY,
    width: cropW,
    height: cropH,
  });

  return await saveScreenshot(cropped);
}

export async function captureWindowById(sourceId: string): Promise<string | null> {
  const sources = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: 3840, height: 2160 },
  });

  const source = sources.find((s) => s.id === sourceId);
  if (!source) return null;

  return await saveScreenshot(source.thumbnail);
}

async function saveScreenshot(image: Electron.NativeImage): Promise<string> {
  const settings = getSettings();
  const id = crypto.randomUUID();
  const timestamp = Date.now();
  const ext = settings.imageFormat;
  const fileName = `screenshot_${new Date(timestamp).toISOString().replace(/[:.]/g, '-')}.${ext}`;
  const filePath = path.join(settings.savePath, fileName);

  // Ensure directory exists
  if (!fs.existsSync(settings.savePath)) {
    fs.mkdirSync(settings.savePath, { recursive: true });
  }

  let buffer: Buffer;
  if (ext === 'jpg') {
    buffer = image.toJPEG(settings.imageQuality);
  } else if (ext === 'bmp') {
    buffer = image.toBitmap();
  } else {
    buffer = image.toPNG();
  }

  fs.writeFileSync(filePath, buffer);

  // Copy to clipboard
  if (settings.copyToClipboard) {
    clipboard.writeImage(image);
  }

  // Create thumbnail
  const thumb = image.resize({ width: 160, height: 90 });
  const thumbnailDataUrl = thumb.toDataURL();

  const size = image.getSize();

  // Add to history
  const record: CaptureRecord = {
    id,
    type: 'screenshot',
    filePath,
    thumbnail: thumbnailDataUrl,
    timestamp,
    width: size.width,
    height: size.height,
  };
  addHistory(record);

  // Show notification
  new Notification({
    title: 'ScreenSnap',
    body: `Screenshot saved: ${fileName}`,
    icon: image.resize({ width: 64, height: 64 }),
  }).show();

  return filePath;
}
