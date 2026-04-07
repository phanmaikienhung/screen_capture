import React, { useState, useEffect, useRef } from 'react';
import type { ScreenSource } from '../../shared/types';
import styles from './ScrollCapture.module.css';

interface ScrollCaptureProps {
  onBack: () => void;
}

function ScrollCapture({ onBack }: ScrollCaptureProps) {
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [selectedSource, setSelectedSource] = useState('');
  const [phase, setPhase] = useState<'select' | 'capturing' | 'done' | 'error'>('select');
  const [frameCount, setFrameCount] = useState(0);
  const [maxScrolls, setMaxScrolls] = useState(30);
  const [scrollDelay, setScrollDelay] = useState(500);
  const [resultPath, setResultPath] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusText, setStatusText] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureActiveRef = useRef(false);

  useEffect(() => {
    loadSources();
    return () => {
      stopStream();
    };
  }, []);

  async function loadSources() {
    try {
      const srcs = await window.electronAPI.getSources();
      setSources(srcs.filter((s: ScreenSource) => !s.isScreen));
    } catch (err) {
      console.error('Failed to load sources:', err);
      setErrorMsg('Failed to load window list. Please try again.');
      setPhase('error');
    }
  }

  function stopStream() {
    captureActiveRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  async function startCapture() {
    if (!selectedSource) return;

    setPhase('capturing');
    setFrameCount(0);
    setErrorMsg('');

    try {
      await window.electronAPI.scrollStart(selectedSource);

      // Get stream from selected window
      const stream = await (navigator.mediaDevices as any).getUserMedia({
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: selectedSource,
            maxWidth: 3840,
            maxHeight: 2160,
          },
        },
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopStream();
        setPhase('select');
        return;
      }

      video.srcObject = stream;
      await video.play();

      // Wait for video to actually produce frames (with timeout)
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Video stream timeout')), 5000);
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          clearTimeout(timeout);
          resolve();
        } else {
          const onReady = () => {
            clearTimeout(timeout);
            video.removeEventListener('loadeddata', onReady);
            resolve();
          };
          video.addEventListener('loadeddata', onReady);
        }
      });

      captureActiveRef.current = true;

      // Capture first frame (full window), then scroll + capture only new content
      let capturedFrames = 0;
      let reachedBottom = false;

      for (let i = 0; i < maxScrolls && captureActiveRef.current; i++) {
        // For all frames after the first: scroll the target window first
        if (i > 0) {
          setStatusText('Scrolling...');
          try {
            await window.electronAPI.scrollSimulate();
          } catch (e) {
            console.warn('Scroll simulate failed:', e);
          }
        }

        // Wait for content to settle after scroll
        await new Promise((r) => setTimeout(r, scrollDelay));

        if (!captureActiveRef.current) break;

        // Ensure video still has valid dimensions
        if (!video || video.videoWidth === 0 || video.videoHeight === 0) break;

        setStatusText(i === 0 ? 'Capturing first frame...' : 'Capturing new content...');

        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          ctx.drawImage(video, 0, 0);

          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png'),
          );

          if (blob && blob.size > 0) {
            const buffer = await blob.arrayBuffer();
            const result = await window.electronAPI.scrollSendFrame(buffer) as { isNew: boolean };

            if (result && result.isNew) {
              capturedFrames++;
              setFrameCount(capturedFrames);
            } else if (i > 0) {
              // Frame is identical to previous — reached bottom of page
              setStatusText('Bottom reached, finishing...');
              reachedBottom = true;
              break;
            }
          }
        } catch (frameErr) {
          console.warn('Frame capture error, skipping:', frameErr);
        }
      }

      // Finish
      stopStream();

      if (capturedFrames === 0) {
        setErrorMsg('No frames were captured. The window may have been closed or inaccessible.');
        setPhase('error');
        return;
      }

      setStatusText(reachedBottom
        ? `Done! Reached bottom after ${capturedFrames} frames. Stitching...`
        : `Captured ${capturedFrames} frames. Stitching...`);

      const resultFilePath = await window.electronAPI.scrollDone();
      if (resultFilePath) {
        setResultPath(resultFilePath as string);
        setPhase('done');
      } else {
        setErrorMsg('Failed to stitch frames. Please try again with different settings.');
        setPhase('error');
      }
    } catch (err: any) {
      console.error('Scroll capture failed:', err);
      stopStream();
      const msg =
        err?.message?.includes('Permission') || err?.message?.includes('NotAllowed')
          ? 'Screen capture permission denied. Please grant access.'
          : err?.message?.includes('timeout')
            ? 'The window did not produce any video frames. Try selecting a different window.'
            : `Capture failed: ${err?.message || 'Unknown error'}`;
      setErrorMsg(msg);
      setPhase('error');
    }
  }

  function cancelCapture() {
    captureActiveRef.current = false;
    stopStream();
    setPhase('select');
  }

  // ── Error phase ──────────────────────────────────────────────

  if (phase === 'error') {
    return (
      <div className={styles.setup}>
        <div className={styles.header}>
          <button className={styles.backBtn} onClick={onBack}>
            &larr; Back
          </button>
          <h2 className={styles.title}>Scrolling Capture</h2>
        </div>
        <div className={styles.errorBox}>
          <p className={styles.errorText}>{errorMsg}</p>
          <button
            className={styles.startBtn}
            onClick={() => {
              setPhase('select');
              setErrorMsg('');
              loadSources();
            }}
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // ── Capturing phase ──────────────────────────────────────────

  if (phase === 'capturing') {
    return (
      <div className={styles.capturing}>
        <video ref={videoRef} className={styles.preview} muted />
        <div className={styles.captureStatus}>
          Frames captured: {frameCount} (max {maxScrolls} scrolls)
        </div>
        <div className={styles.progressBar}>
          <div
            className={styles.progress}
            style={{ width: `${(frameCount / maxScrolls) * 100}%` }}
          />
        </div>
        <p className={styles.hint}>{statusText || 'Auto-scrolling and capturing...'}</p>
        <button className={styles.cancelBtn} onClick={cancelCapture}>
          Cancel
        </button>
      </div>
    );
  }

  // ── Done phase ───────────────────────────────────────────────

  if (phase === 'done') {
    return (
      <div className={styles.done}>
        <h3>Scroll Capture Complete</h3>
        <p className={styles.info}>{frameCount} frames stitched</p>
        {resultPath && <p className={styles.path}>Saved: {resultPath}</p>}
        <div className={styles.doneActions}>
          {resultPath && (
            <button
              className={styles.editBtn}
              onClick={() => window.electronAPI.openAnnotator(resultPath)}
            >
              Edit
            </button>
          )}
          <button className={styles.backBtn} onClick={onBack}>
            Done
          </button>
        </div>
      </div>
    );
  }

  // ── Select phase ─────────────────────────────────────────────

  return (
    <div className={styles.setup}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>
          &larr; Back
        </button>
        <h2 className={styles.title}>Scrolling Capture</h2>
      </div>

      <div className={styles.field}>
        <label className={styles.label}>Select Window</label>
        {sources.length === 0 ? (
          <p className={styles.hint}>No windows found. Open a window and try refreshing.</p>
        ) : (
          <div className={styles.sourceGrid}>
            {sources.map((src) => (
              <button
                key={src.id}
                className={`${styles.sourceCard} ${selectedSource === src.id ? styles.selected : ''}`}
                onClick={() => setSelectedSource(src.id)}
              >
                <img src={src.thumbnailDataUrl} alt={src.name} className={styles.sourceThumb} />
                <span className={styles.sourceName}>{src.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.settingsRow}>
        <div className={styles.field}>
          <label className={styles.label}>Max scrolls</label>
          <input
            type="number"
            value={maxScrolls}
            onChange={(e) => setMaxScrolls(Number(e.target.value))}
            min={5}
            max={100}
            className={styles.input}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Delay (ms)</label>
          <input
            type="number"
            value={scrollDelay}
            onChange={(e) => setScrollDelay(Number(e.target.value))}
            min={200}
            max={3000}
            step={100}
            className={styles.input}
          />
        </div>
      </div>

      <p className={styles.hint}>
        The app will auto-scroll the target window and capture each new section.
        Frames are stitched into a single tall image. Stops automatically when
        the bottom is reached or after max scrolls.
      </p>

      <div className={styles.actionRow}>
        <button className={styles.startBtn} onClick={startCapture} disabled={!selectedSource}>
          Start Scroll Capture
        </button>
        <button
          className={styles.refreshBtn}
          onClick={() => loadSources()}
          title="Refresh window list"
        >
          Refresh
        </button>
      </div>
    </div>
  );
}

export default ScrollCapture;
