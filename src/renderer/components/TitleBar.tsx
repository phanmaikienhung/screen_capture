import React, { useState, useEffect } from 'react';
import styles from './TitleBar.module.css';

function TitleBar() {
  const [appVersion, setAppVersion] = useState('');
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    window.electronAPI.getAppVersion().then(setAppVersion);
    window.electronAPI.isMaximized().then(setMaximized);
  }, []);

  async function handleMaximize() {
    const isMax = await window.electronAPI.maximizeToggle();
    setMaximized(isMax);
  }

  return (
    <div className={styles.titleBar}>
      <div className={styles.dragRegion}>
        <svg className={styles.appIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
          <circle cx="12" cy="13" r="4"/>
        </svg>
        <span className={styles.title}>ScreenSnap</span>
        {appVersion && <span className={styles.version}>v{appVersion}</span>}
      </div>
      <div className={styles.controls}>
        <button
          className={styles.controlBtn}
          onClick={() => window.electronAPI.minimizeToTray()}
          title="Minimize to tray"
        >
          &#x2500;
        </button>
        <button
          className={styles.controlBtn}
          onClick={handleMaximize}
          title={maximized ? 'Restore' : 'Maximize'}
        >
          {maximized ? '\u29C9' : '\u25A1'}
        </button>
        <button
          className={`${styles.controlBtn} ${styles.closeBtn}`}
          onClick={() => window.electronAPI.closeApp()}
          title="Close"
        >
          &#x2715;
        </button>
      </div>
    </div>
  );
}

export default TitleBar;
