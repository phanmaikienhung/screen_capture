import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { Notification, nativeImage } from 'electron';
import { getSettings, addHistory } from '../store';
import type { CaptureRecord } from '../../shared/types';

let frames: Buffer[] = [];

export function startScrollCapture(): void {
  frames = [];
}

export function addScrollFrame(frameData: Buffer): void {
  frames.push(frameData);
}

export async function finishScrollCapture(): Promise<string | null> {
  if (frames.length === 0) return null;

  const settings = getSettings();
  const id = crypto.randomUUID();
  const timestamp = Date.now();
  const ext = settings.imageFormat;
  const fileName = `scroll_${new Date(timestamp).toISOString().replace(/[:.]/g, '-')}.${ext}`;
  const filePath = path.join(settings.savePath, fileName);

  if (!fs.existsSync(settings.savePath)) {
    fs.mkdirSync(settings.savePath, { recursive: true });
  }

  try {
    // Convert frames to nativeImages and stitch them
    const images = frames.map((buf) => nativeImage.createFromBuffer(buf));

    if (images.length === 1) {
      // Single frame - just save it
      const buffer = ext === 'jpg' ? images[0].toJPEG(settings.imageQuality) : images[0].toPNG();
      fs.writeFileSync(filePath, buffer);
    } else {
      // Stitch images vertically with overlap detection
      const stitched = await stitchImages(images);
      const buffer = ext === 'jpg' ? stitched.toJPEG(settings.imageQuality) : stitched.toPNG();
      fs.writeFileSync(filePath, buffer);
    }

    const finalImage = nativeImage.createFromPath(filePath);
    const size = finalImage.getSize();

    const record: CaptureRecord = {
      id,
      type: 'scrolling',
      filePath,
      thumbnail: finalImage.resize({ width: 160, height: 90 }).toDataURL(),
      timestamp,
      width: size.width,
      height: size.height,
    };
    addHistory(record);

    new Notification({
      title: 'ScreenSnap',
      body: `Scrolling capture saved (${frames.length} frames): ${fileName}`,
    }).show();

    frames = [];
    return filePath;
  } catch (err) {
    console.error('Scroll capture stitch failed:', err);
    frames = [];
    return null;
  }
}

async function stitchImages(images: Electron.NativeImage[]): Promise<Electron.NativeImage> {
  // Simple vertical stitching with overlap detection using pixel comparison
  const firstSize = images[0].getSize();
  const width = firstSize.width;

  let resultBitmap = images[0].toBitmap();
  let resultHeight = firstSize.height;

  for (let i = 1; i < images.length; i++) {
    const currentImage = images[i];
    const currentSize = currentImage.getSize();
    const currentBitmap = currentImage.toBitmap();

    // Find overlap between bottom of result and top of current
    const overlapRows = findOverlap(
      resultBitmap,
      width,
      resultHeight,
      currentBitmap,
      currentSize.width,
      currentSize.height
    );

    // New rows to add from current image (skip overlapping rows)
    const newRowsStart = overlapRows;
    const newRowsCount = currentSize.height - newRowsStart;

    if (newRowsCount <= 0) continue; // Current image is fully contained in result

    // Create new buffer
    const newHeight = resultHeight + newRowsCount;
    const newBitmap = Buffer.alloc(newHeight * width * 4);

    // Copy existing result
    resultBitmap.copy(newBitmap, 0, 0, resultHeight * width * 4);

    // Copy new rows from current image
    const srcOffset = newRowsStart * currentSize.width * 4;
    const destOffset = resultHeight * width * 4;
    const bytesToCopy = newRowsCount * Math.min(width, currentSize.width) * 4;
    currentBitmap.copy(newBitmap, destOffset, srcOffset, srcOffset + bytesToCopy);

    resultBitmap = newBitmap;
    resultHeight = newHeight;
  }

  return nativeImage.createFromBuffer(resultBitmap, {
    width,
    height: resultHeight,
  });
}

function findOverlap(
  bitmap1: Buffer,
  width1: number,
  height1: number,
  bitmap2: Buffer,
  width2: number,
  height2: number
): number {
  const sampleWidth = Math.min(width1, width2);
  const maxOverlap = Math.min(Math.floor(height1 / 2), Math.floor(height2 / 2), 200);
  const sampleCols = [
    Math.floor(sampleWidth * 0.25),
    Math.floor(sampleWidth * 0.5),
    Math.floor(sampleWidth * 0.75),
  ];

  for (let overlap = maxOverlap; overlap >= 10; overlap--) {
    let matches = 0;
    const totalChecks = sampleCols.length * overlap;

    for (const col of sampleCols) {
      for (let row = 0; row < overlap; row++) {
        const idx1 = ((height1 - overlap + row) * width1 + col) * 4;
        const idx2 = (row * width2 + col) * 4;

        const dr = Math.abs(bitmap1[idx1] - bitmap2[idx2]);
        const dg = Math.abs(bitmap1[idx1 + 1] - bitmap2[idx2 + 1]);
        const db = Math.abs(bitmap1[idx1 + 2] - bitmap2[idx2 + 2]);

        if (dr < 10 && dg < 10 && db < 10) {
          matches++;
        }
      }
    }

    if (matches / totalChecks > 0.9) {
      return overlap;
    }
  }

  return 0; // No overlap found
}
