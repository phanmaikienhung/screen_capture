import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Notification } from 'electron';
import { getSettings, addHistory } from '../store';
import type { CaptureRecord } from '../../shared/types';

let currentFilePath: string | null = null;
let writeStream: fs.WriteStream | null = null;
let recordingStartTime: number = 0;
let totalBytesWritten: number = 0;

export function startVideoFile(): string {
  const settings = getSettings();
  const timestamp = Date.now();
  recordingStartTime = timestamp;
  totalBytesWritten = 0;

  const fileName = `recording_${new Date(timestamp).toISOString().replace(/[:.]/g, '-')}.webm`;
  currentFilePath = path.join(settings.savePath, fileName);

  // Ensure directory exists
  if (!fs.existsSync(settings.savePath)) {
    fs.mkdirSync(settings.savePath, { recursive: true });
  }

  writeStream = fs.createWriteStream(currentFilePath, { flags: 'w' });
  writeStream.on('error', (err) => {
    console.error('Video write stream error:', err);
  });
  return currentFilePath;
}

export function writeVideoChunk(chunk: Buffer): void {
  if (writeStream && !writeStream.destroyed) {
    writeStream.write(chunk);
    totalBytesWritten += chunk.length;
  }
}

export function stopVideoFile(): string | null {
  if (writeStream) {
    try {
      writeStream.end();
    } catch (err) {
      console.error('Error ending video write stream:', err);
    }
    writeStream = null;
  }

  const filePath = currentFilePath;
  if (!filePath) return null;

  const duration = Date.now() - recordingStartTime;
  const id = crypto.randomUUID();

  // Add to history
  const record: CaptureRecord = {
    id,
    type: 'video',
    filePath,
    thumbnail: '', // Video thumbnails could be generated later
    timestamp: recordingStartTime,
    width: 0,
    height: 0,
  };
  addHistory(record);

  const durationStr = formatDuration(duration);
  const sizeStr = formatSize(totalBytesWritten);

  new Notification({
    title: 'ScreenSnap',
    body: `Recording saved (${durationStr}, ${sizeStr}): ${path.basename(filePath)}`,
  }).show();

  currentFilePath = null;
  recordingStartTime = 0;
  totalBytesWritten = 0;

  return filePath;
}

export function isWriting(): boolean {
  return writeStream !== null && !writeStream.destroyed;
}

export function getBytesWritten(): number {
  return totalBytesWritten;
}

export async function checkDiskSpace(targetPath: string): Promise<{ free: number; total: number }> {
  // Use a simple approach - check disk space via fs
  try {
    const stats = fs.statfsSync(targetPath);
    return {
      free: stats.bavail * stats.bsize,
      total: stats.blocks * stats.bsize,
    };
  } catch {
    // Fallback: assume enough space
    return { free: Number.MAX_SAFE_INTEGER, total: Number.MAX_SAFE_INTEGER };
  }
}

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
