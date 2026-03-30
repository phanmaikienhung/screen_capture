import React, { useState, useEffect, useRef } from 'react';
import type { ScreenSource } from '../../shared/types';
import styles from './ScrollCapture.module.css';

interface ScrollCaptureProps {
  onBack: () => void;
}

function ScrollCapture({ onBack }: ScrollCaptureProps) {
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [selectedSource, setSelectedSource] = useState('');
  const [phase, setPhase] = useState<'select' | 'capturing' | 'done'>('select');
  const [frameCount, setFrameCount] = useState(0);
  const [scrollCount, setScrollCount] = useState(10);
  const [scrollDelay, setScrollDelay] = useState(500);
  const [resultPath, setResultPath] = useState<string | null>(null);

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
    const srcs = await window.electronAPI.getSources();
    setSources(srcs.filter((s: ScreenSource) => !s.isScreen)); // Only windows for scroll capture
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
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      captureActiveRef.current = true;

      // Capture frames with scrolling
      for (let i = 0; i < scrollCount && captureActiveRef.current; i++) {
        await new Promise((r) => setTimeout(r, scrollDelay));

        if (!captureActiveRef.current) break;

        // Capture current frame from video
        const video = videoRef.current;
        if (!video) break;

        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;

        ctx.drawImage(video, 0, 0);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png')
        );

        if (blob) {
          const buffer = await blob.arrayBuffer();
          await window.electronAPI.scrollSendFrame(buffer);
          setFrameCount((c) => c + 1);
        }
      }

      // Finish
      stopStream();
      const path = await window.electronAPI.scrollDone();
      setResultPath(path as string | null);
      setPhase('done');
    } catch (err) {
      console.error('Scroll capture failed:', err);
      stopStream();
      setPhase('select');
    }
  }

  function cancelCapture() {
    captureActiveRef.current = false;
    stopStream();
    setPhase('select');
  }

  if (phase === 'capturing') {
    return (
      <div className={styles.capturing}>
        <video ref={videoRef} className={styles.preview} muted />
        <div className={styles.captureStatus}>
          Capturing frames: {frameCount} / {scrollCount}
        </div>
        <div className={styles.progressBar}>
          <div className={styles.progress} style={{ width: `${(frameCount / scrollCount) * 100}%` }} />
        </div>
        <button className={styles.cancelBtn} onClick={cancelCapture}>Cancel</button>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className={styles.done}>
        <h3>Scroll Capture Complete</h3>
        <p className={styles.info}>{frameCount} frames stitched</p>
        {resultPath && (
          <p className={styles.path}>Saved: {resultPath}</p>
        )}
        <div className={styles.doneActions}>
          {resultPath && (
            <button className={styles.editBtn} onClick={() => window.electronAPI.openAnnotator(resultPath)}>
              Edit
            </button>
          )}
          <button className={styles.backBtn} onClick={onBack}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.setup}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>&larr; Back</button>
        <h2 className={styles.title}>Scrolling Capture</h2>
      </div>

      <div className={styles.field}>
        <label className={styles.label}>Select Window</label>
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
      </div>

      <div className={styles.settingsRow}>
        <div className={styles.field}>
          <label className={styles.label}>Scroll steps</label>
          <input
            type="number"
            value={scrollCount}
            onChange={(e) => setScrollCount(Number(e.target.value))}
            min={2}
            max={50}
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
        Scroll manually in the target window while frames are being captured.
        Each frame will be stitched into a single tall image.
      </p>

      <button className={styles.startBtn} onClick={startCapture} disabled={!selectedSource}>
        Start Scroll Capture
      </button>
    </div>
  );
}

export default ScrollCapture;
