import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { Notification, nativeImage } from 'electron';
import { getSettings, addHistory } from '../store';
import type { CaptureRecord } from '../../shared/types';
import { initScrollHelper, sendScroll, stopScrollHelper } from './scroll-helper';

let frames: Buffer[] = [];
let currentSourceId: string = '';
let lastBitmap: Buffer | null = null;
let lastBitmapWidth: number = 0;
let lastBitmapHeight: number = 0;

export async function startScrollCapture(sourceId: string): Promise<void> {
  frames = [];
  lastBitmap = null;
  lastBitmapWidth = 0;
  lastBitmapHeight = 0;
  currentSourceId = sourceId;

  // Extract window handle from sourceId (format: "window:HWND:0")
  const match = sourceId.match(/window:(\d+)/);
  if (match) {
    try {
      await initScrollHelper(match[1]);
    } catch (err) {
      console.error('Failed to init scroll helper:', err);
    }
  }
}

export async function simulateScrollDown(): Promise<void> {
  await sendScroll(-3);
}

export function cleanupScroll(): void {
  stopScrollHelper();
}

/**
 * Add a scroll frame and compare with previous frame.
 * Returns { isNew: true } if the frame has new content,
 * { isNew: false } if the frame is nearly identical to the previous (bottom reached).
 */
export function addScrollFrame(frameData: Buffer): { isNew: boolean } {
  try {
    const img = nativeImage.createFromBuffer(frameData);
    const size = img.getSize();
    if (size.width === 0 || size.height === 0) {
      return { isNew: false };
    }

    const bitmap = img.toBitmap();

    // Compare with previous frame to detect if scroll produced new content
    if (lastBitmap && lastBitmapWidth === size.width && lastBitmapHeight === size.height) {
      const similarity = compareBitmaps(lastBitmap, bitmap, size.width, size.height);
      if (similarity > 0.97) {
        // Frames are nearly identical — bottom reached, no new content
        console.log(`scroll-capture: frames are ${(similarity * 100).toFixed(1)}% similar, stopping`);
        return { isNew: false };
      }
    }

    // Store raw frame data for later stitching
    frames.push(frameData);

    // Keep track of last frame bitmap for comparison
    lastBitmap = bitmap;
    lastBitmapWidth = size.width;
    lastBitmapHeight = size.height;

    return { isNew: true };
  } catch {
    return { isNew: false };
  }
}

/**
 * Compare two bitmaps by sampling pixels. Returns 0..1 similarity ratio.
 */
function compareBitmaps(bmp1: Buffer, bmp2: Buffer, width: number, height: number): number {
  const totalPixels = width * height;
  // Sample ~500 pixels spread across the image (skip edges which may have scrollbar)
  const sampleCount = Math.min(500, totalPixels);
  const innerWidth = Math.floor(width * 0.85); // exclude right 15% (scrollbar area)
  const startX = Math.floor(width * 0.05);     // exclude left 5%

  let matches = 0;
  for (let i = 0; i < sampleCount; i++) {
    const row = Math.floor((i / sampleCount) * height);
    const col = startX + Math.floor((i * 7 + 13) % innerWidth); // pseudo-random spread
    const idx = (row * width + col) * 4;

    if (idx + 2 >= bmp1.length || idx + 2 >= bmp2.length) continue;

    const dr = Math.abs(bmp1[idx] - bmp2[idx]);
    const dg = Math.abs(bmp1[idx + 1] - bmp2[idx + 1]);
    const db = Math.abs(bmp1[idx + 2] - bmp2[idx + 2]);

    if (dr < 8 && dg < 8 && db < 8) {
      matches++;
    }
  }

  return matches / sampleCount;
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
    // Convert frames to nativeImages, filtering out invalid ones
    const images: Electron.NativeImage[] = [];
    for (const buf of frames) {
      try {
        const img = nativeImage.createFromBuffer(buf);
        const size = img.getSize();
        if (size.width > 0 && size.height > 0) {
          images.push(img);
        }
      } catch {
        // Skip invalid frames
      }
    }

    if (images.length === 0) {
      frames = [];
      lastBitmap = null;
      return null;
    }

    let outputBuffer: Buffer;

    if (images.length === 1) {
      outputBuffer = ext === 'jpg' ? images[0].toJPEG(settings.imageQuality) : images[0].toPNG();
    } else {
      const stitched = stitchImages(images);
      if (!stitched) {
        frames = [];
        lastBitmap = null;
        return null;
      }
      outputBuffer = ext === 'jpg' ? stitched.toJPEG(settings.imageQuality) : stitched.toPNG();
    }

    fs.writeFileSync(filePath, outputBuffer);

    const finalImage = nativeImage.createFromPath(filePath);
    const size = finalImage.getSize();

    if (size.width === 0 || size.height === 0) {
      frames = [];
      lastBitmap = null;
      return null;
    }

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
      body: `Scrolling capture saved (${images.length} frames stitched): ${fileName}`,
    }).show();

    frames = [];
    lastBitmap = null;
    return filePath;
  } catch (err) {
    console.error('Scroll capture stitch failed:', err);
    frames = [];
    lastBitmap = null;
    return null;
  }
}

function stitchImages(images: Electron.NativeImage[]): Electron.NativeImage | null {
  try {
    // Use the first valid image's width as target width
    const firstSize = images[0].getSize();
    const targetWidth = firstSize.width;

    // Collect bitmaps and normalize widths
    interface FrameData {
      bitmap: Buffer;
      width: number;
      height: number;
    }

    const frameDataList: FrameData[] = [];
    for (const img of images) {
      const size = img.getSize();
      let bitmap: Buffer;
      let w = size.width;
      let h = size.height;

      // If width doesn't match, resize to target width
      if (w !== targetWidth) {
        const resized = img.resize({ width: targetWidth });
        const resizedSize = resized.getSize();
        bitmap = resized.toBitmap();
        w = resizedSize.width;
        h = resizedSize.height;
      } else {
        bitmap = img.toBitmap();
      }

      // Validate bitmap size matches expected
      const expectedLen = w * h * 4;
      if (bitmap.length >= expectedLen) {
        frameDataList.push({ bitmap, width: w, height: h });
      }
    }

    if (frameDataList.length === 0) return null;
    if (frameDataList.length === 1) {
      return nativeImage.createFromBuffer(frameDataList[0].bitmap, {
        width: frameDataList[0].width,
        height: frameDataList[0].height,
      });
    }

    // Start with first frame (full window capture)
    let resultBitmap = frameDataList[0].bitmap;
    let resultHeight = frameDataList[0].height;
    const width = frameDataList[0].width;

    for (let i = 1; i < frameDataList.length; i++) {
      const current = frameDataList[i];

      // Find how many rows at the top of 'current' overlap with
      // the bottom of 'result'. The overlap can be up to ~95% of
      // the frame height (small scroll = large overlap).
      const overlapRows = findOverlap(
        resultBitmap,
        width,
        resultHeight,
        current.bitmap,
        current.width,
        current.height,
      );

      // Only append the rows BELOW the overlap (= new content)
      const newRowsStart = overlapRows;
      const newRowsCount = current.height - newRowsStart;

      if (newRowsCount <= 0) continue; // entirely overlapping, skip

      // Create new combined buffer
      const newHeight = resultHeight + newRowsCount;
      const rowBytes = width * 4;
      const newBitmap = Buffer.alloc(newHeight * rowBytes);

      // Copy existing result
      const existingBytes = resultHeight * rowBytes;
      if (existingBytes <= resultBitmap.length) {
        resultBitmap.copy(newBitmap, 0, 0, existingBytes);
      }

      // Copy only the new rows from current frame
      const srcStart = newRowsStart * current.width * 4;
      const destStart = existingBytes;
      const copyRowBytes = Math.min(width, current.width) * 4;

      for (let row = 0; row < newRowsCount; row++) {
        const srcOff = srcStart + row * current.width * 4;
        const dstOff = destStart + row * rowBytes;
        if (srcOff + copyRowBytes <= current.bitmap.length && dstOff + copyRowBytes <= newBitmap.length) {
          current.bitmap.copy(newBitmap, dstOff, srcOff, srcOff + copyRowBytes);
        }
      }

      resultBitmap = newBitmap;
      resultHeight = newHeight;
    }

    return nativeImage.createFromBuffer(resultBitmap, {
      width,
      height: resultHeight,
    });
  } catch (err) {
    console.error('Stitch error:', err);
    return null;
  }
}

/**
 * Find how many rows at the top of bitmap2 overlap with the bottom of bitmap1.
 * Uses aggressive search: overlap can be up to 95% of the smaller frame height,
 * because a small scroll means most of the frame is duplicated.
 */
function findOverlap(
  bitmap1: Buffer,
  width1: number,
  height1: number,
  bitmap2: Buffer,
  width2: number,
  height2: number,
): number {
  const sampleWidth = Math.min(width1, width2);
  // Allow overlap up to 95% of frame height (small scroll = big overlap)
  const maxOverlap = Math.min(
    Math.floor(height1 * 0.95),
    Math.floor(height2 * 0.95),
  );

  if (maxOverlap < 10) return 0;

  // Sample 8 columns spread across inner 80% of width (avoid scrollbar)
  const innerStart = Math.floor(sampleWidth * 0.1);
  const innerEnd = Math.floor(sampleWidth * 0.85);
  const colStep = Math.floor((innerEnd - innerStart) / 8);
  const sampleCols: number[] = [];
  for (let c = innerStart; c < innerEnd; c += colStep) {
    sampleCols.push(c);
  }

  // Search from large overlap to small (we expect large overlap with small scrolls)
  // Use binary-style search: first scan at coarse intervals, then refine
  let bestOverlap = 0;

  // Coarse scan: check every 5th row
  for (let overlap = maxOverlap; overlap >= 10; overlap -= 5) {
    if (testOverlapMatch(bitmap1, width1, height1, bitmap2, width2, sampleCols, overlap, 0.80)) {
      bestOverlap = overlap;
      break;
    }
  }

  // Refine: check nearby rows at single-row granularity
  if (bestOverlap > 0) {
    for (let overlap = Math.min(bestOverlap + 4, maxOverlap); overlap >= bestOverlap - 4 && overlap >= 10; overlap--) {
      if (testOverlapMatch(bitmap1, width1, height1, bitmap2, width2, sampleCols, overlap, 0.85)) {
        return overlap;
      }
    }
    return bestOverlap;
  }

  return 0;
}

/**
 * Test whether a specific overlap size produces a good match.
 * Samples multiple rows within the overlap zone.
 */
function testOverlapMatch(
  bitmap1: Buffer,
  width1: number,
  height1: number,
  bitmap2: Buffer,
  width2: number,
  sampleCols: number[],
  overlap: number,
  threshold: number,
): boolean {
  // Sample ~20 rows within the overlap
  const rowStep = Math.max(1, Math.floor(overlap / 20));
  let matches = 0;
  let totalChecks = 0;

  for (let row = 0; row < overlap; row += rowStep) {
    for (const col of sampleCols) {
      const idx1 = ((height1 - overlap + row) * width1 + col) * 4;
      const idx2 = (row * width2 + col) * 4;

      if (idx1 + 2 >= bitmap1.length || idx2 + 2 >= bitmap2.length) continue;

      totalChecks++;

      const dr = Math.abs(bitmap1[idx1] - bitmap2[idx2]);
      const dg = Math.abs(bitmap1[idx1 + 1] - bitmap2[idx2 + 1]);
      const db = Math.abs(bitmap1[idx1 + 2] - bitmap2[idx2 + 2]);

      if (dr < 15 && dg < 15 && db < 15) {
        matches++;
      }
    }
  }

  if (totalChecks === 0) return false;
  return (matches / totalChecks) >= threshold;
}
