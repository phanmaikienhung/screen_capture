import React, { useState, useEffect } from 'react';
import type { CaptureRecord, CaptureMode } from '../../shared/types';
import styles from './Dashboard.module.css';

interface DashboardProps {
  onNavigate: (route: string) => void;
}

function Dashboard({ onNavigate }: DashboardProps) {
  const [captureMode, setCaptureMode] = useState<CaptureMode>('region');
  const [history, setHistory] = useState<CaptureRecord[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);

  useEffect(() => {
    loadHistory();

    // Reload history whenever window regains focus/visibility (e.g. after capture)
    const onFocus = () => loadHistory();
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadHistory();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  async function loadHistory() {
    const records = await window.electronAPI.getHistory();
    setHistory(records.slice(0, 8));
  }

  async function handleDelete(e: React.MouseEvent, record: CaptureRecord) {
    e.stopPropagation();
    await window.electronAPI.deleteHistory(record.id, true);
    loadHistory();
  }

  async function handleCapture() {
    setIsCapturing(true);
    try {
      switch (captureMode) {
        case 'region':
          await window.electronAPI.captureRegionStart();
          break;
        case 'fullscreen':
          onNavigate('screen-picker');
          break;
        case 'window':
          onNavigate('window-picker');
          break;
      }
    } finally {
      setIsCapturing(false);
    }
  }

  return (
    <div className={styles.dashboard}>
      {/* Main capture buttons */}
      <div className={styles.modeCards}>
        <button
          className={styles.modeCard}
          onClick={handleCapture}
        >
          <div className={styles.modeIcon}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
              <circle cx="12" cy="13" r="4"/>
            </svg>
          </div>
          <div className={styles.modeLabel}>Screenshot</div>
        </button>
        <button
          className={styles.modeCard}
          onClick={() => onNavigate('video')}
        >
          <div className={styles.modeIcon}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="6" width="15" height="13" rx="2"/>
              <path d="M17 10l4.5-2.5v9L17 14"/>
            </svg>
          </div>
          <div className={styles.modeLabel}>Video Record</div>
        </button>
        <button
          className={styles.modeCard}
          onClick={() => onNavigate('scroll')}
        >
          <div className={styles.modeIcon}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="2" width="14" height="20" rx="2"/>
              <line x1="9" y1="7" x2="15" y2="7" opacity="0.5"/>
              <line x1="9" y1="10" x2="15" y2="10" opacity="0.5"/>
              <line x1="9" y1="13" x2="15" y2="13" opacity="0.5"/>
              <path d="M12 18l-2-2h4l-2 2z" fill="currentColor" stroke="none"/>
              <path d="M12 4l-2 2h4l-2-2z" fill="currentColor" stroke="none"/>
            </svg>
          </div>
          <div className={styles.modeLabel}>Scroll Capture</div>
        </button>
      </div>

      {/* Capture mode selector */}
      <div className={styles.section}>
        <div className={styles.sectionTitle}>Capture Mode</div>
        <div className={styles.modeSelector}>
          {(['region', 'fullscreen', 'window'] as CaptureMode[]).map((mode) => (
            <label key={mode} className={styles.radioLabel}>
              <input
                type="radio"
                name="captureMode"
                checked={captureMode === mode}
                onChange={() => setCaptureMode(mode)}
                className={styles.radio}
              />
              <span className={styles.radioText}>
                {mode === 'region' ? 'Region' : mode === 'fullscreen' ? 'Full Screen' : 'Window'}
              </span>
            </label>
          ))}
        </div>
        <button
          className={styles.captureBtn}
          onClick={handleCapture}
          disabled={isCapturing}
        >
          {isCapturing ? 'Capturing...' : 'Capture'}
        </button>
      </div>

      {/* Quick actions */}
      <div className={styles.quickActions}>
        <button className={styles.quickBtn} onClick={() => onNavigate('schedule')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
          Schedule
        </button>
        <button className={styles.quickBtn} onClick={() => onNavigate('settings')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3"/>
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
          </svg>
          Settings
        </button>
      </div>

      {/* Recent captures */}
      {history.length > 0 && (
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Recent Captures</div>
          <div className={styles.thumbnails}>
            {history.map((record) => (
              <div
                key={record.id}
                className={styles.thumbnail}
                onClick={() => {
                  if (record.type === 'screenshot' || record.type === 'scrolling') {
                    window.electronAPI.openAnnotator(record.filePath);
                  }
                }}
                title={`${record.type} - ${new Date(record.timestamp).toLocaleString()}`}
              >
                {record.thumbnail ? (
                  <img src={record.thumbnail} alt="" className={styles.thumbImg} />
                ) : (
                  <div className={styles.thumbPlaceholder}>
                    {record.type === 'video' ? '\uD83C\uDFA5' : '\uD83D\uDCF7'}
                  </div>
                )}
                <div className={styles.thumbType}>{record.type}</div>
                <button
                  className={styles.thumbDelete}
                  onClick={(e) => handleDelete(e, record)}
                  title="Delete"
                >
                  x
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hotkey hints */}
      <div className={styles.hotkeys}>
        <span>Ctrl+Shift+S</span> Screenshot &nbsp;
        <span>Ctrl+Shift+V</span> Video &nbsp;
        <span>Ctrl+Shift+C</span> Scroll
      </div>
    </div>
  );
}

export default Dashboard;
