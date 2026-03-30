import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { ScreenSource, VideoResolution } from '../../shared/types';
import styles from './VideoRecorder.module.css';

interface VideoRecorderProps {
  onBack: () => void;
}

function VideoRecorder({ onBack }: VideoRecorderProps) {
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>('');
  const [resolution, setResolution] = useState<VideoResolution>('native');
  const [fps, setFps] = useState(30);
  const [bitrate, setBitrate] = useState(8000);
  const [hasAudio, setHasAudio] = useState(false);
  const [maxDuration, setMaxDuration] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<'setup' | 'recording'>('setup');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef(0);

  useEffect(() => {
    loadSources();
    return () => {
      stopRecording();
    };
  }, []);

  async function loadSources() {
    const srcs = await window.electronAPI.getSources();
    setSources(srcs);
    if (srcs.length > 0) {
      setSelectedSource(srcs[0].id);
    }
  }

  function getResolutionConstraints(): { width: number; height: number } | undefined {
    switch (resolution) {
      case '4k': return { width: 3840, height: 2160 };
      case '1080p': return { width: 1920, height: 1080 };
      case '720p': return { width: 1280, height: 720 };
      default: return undefined;
    }
  }

  async function startRecording() {
    try {
      const resConstraint = getResolutionConstraints();

      const constraints: any = {
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: selectedSource,
            ...(resConstraint ? {
              maxWidth: resConstraint.width,
              maxHeight: resConstraint.height,
              minWidth: resConstraint.width,
              minHeight: resConstraint.height,
            } : {}),
            maxFrameRate: fps,
          },
        },
      };

      const stream = await (navigator.mediaDevices as any).getUserMedia(constraints);
      streamRef.current = stream;

      // Start video file on main process
      await window.electronAPI.videoStart({
        sourceId: selectedSource,
        resolution,
        bitrate,
        fps,
        hasAudio,
        maxDuration,
      });

      const mimeType = 'video/webm;codecs=vp9';
      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported(mimeType) ? mimeType : 'video/webm',
        videoBitsPerSecond: bitrate * 1000,
      });

      recorder.ondataavailable = async (event) => {
        if (event.data && event.data.size > 0) {
          const buffer = await event.data.arrayBuffer();
          await window.electronAPI.videoWriteChunk(buffer);
        }
      };

      recorder.onstop = async () => {
        await window.electronAPI.videoStop();
        cleanup();
      };

      // Start with timeslice for chunked recording (1 second chunks)
      recorder.start(1000);
      mediaRecorderRef.current = recorder;

      setIsRecording(true);
      setPhase('recording');
      startTimeRef.current = Date.now();

      // Timer
      timerRef.current = setInterval(() => {
        const now = Date.now();
        const elapsedSec = Math.floor((now - startTimeRef.current) / 1000);
        setElapsed(elapsedSec);

        // Auto-stop check
        if (maxDuration > 0 && elapsedSec >= maxDuration * 60) {
          stopRecording();
        }
      }, 500);
    } catch (err) {
      console.error('Failed to start recording:', err);
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    cleanup();
  }

  function togglePause() {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (recorder.state === 'recording') {
      recorder.pause();
      setIsPaused(true);
    } else if (recorder.state === 'paused') {
      recorder.resume();
      setIsPaused(false);
    }
  }

  function cleanup() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setIsPaused(false);
    setElapsed(0);
    setPhase('setup');
  }

  function formatTime(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  if (phase === 'recording') {
    return (
      <div className={styles.recording}>
        <div className={styles.recIndicator}>
          <span className={styles.recDot} />
          {isPaused ? 'PAUSED' : 'REC'}
        </div>
        <div className={styles.timer}>
          {formatTime(elapsed)}
          {maxDuration > 0 && <span className={styles.maxTime}> / {formatTime(maxDuration * 60)}</span>}
        </div>
        <div className={styles.recInfo}>
          <span>{resolution === 'native' ? 'Native' : resolution.toUpperCase()}</span>
          <span>{bitrate} kbps</span>
          <span>{hasAudio ? 'Audio On' : 'Audio Off'}</span>
        </div>
        <div className={styles.recControls}>
          <button className={styles.pauseBtn} onClick={togglePause}>
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button className={styles.stopBtn} onClick={stopRecording}>
            Stop
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.setup}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>&larr; Back</button>
        <h2 className={styles.title}>Video Recording</h2>
      </div>

      {/* Source selection */}
      <div className={styles.field}>
        <label className={styles.label}>Source</label>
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

      {/* Settings */}
      <div className={styles.settingsGrid}>
        <div className={styles.field}>
          <label className={styles.label}>Resolution</label>
          <select value={resolution} onChange={(e) => setResolution(e.target.value as VideoResolution)} className={styles.select}>
            <option value="native">Native</option>
            <option value="4k">4K (3840x2160)</option>
            <option value="1080p">1080p</option>
            <option value="720p">720p</option>
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>FPS</label>
          <select value={fps} onChange={(e) => setFps(Number(e.target.value))} className={styles.select}>
            <option value={30}>30</option>
            <option value={60}>60</option>
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Bitrate (kbps)</label>
          <input
            type="number"
            value={bitrate}
            onChange={(e) => setBitrate(Number(e.target.value))}
            min={500}
            max={50000}
            className={styles.input}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label}>Max Duration (min, 0=unlimited)</label>
          <input
            type="number"
            value={maxDuration}
            onChange={(e) => setMaxDuration(Number(e.target.value))}
            min={0}
            max={240}
            className={styles.input}
          />
        </div>
      </div>

      <label className={styles.checkboxLabel}>
        <input type="checkbox" checked={hasAudio} onChange={(e) => setHasAudio(e.target.checked)} />
        <span>System Audio</span>
      </label>

      <button className={styles.startBtn} onClick={startRecording} disabled={!selectedSource}>
        Start Recording
      </button>
    </div>
  );
}

export default VideoRecorder;
