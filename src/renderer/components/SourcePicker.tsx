import React, { useState, useEffect } from 'react';
import type { ScreenSource } from '../../shared/types';
import styles from './SourcePicker.module.css';

interface SourcePickerProps {
  mode: 'screenshot' | 'video' | 'screen';
  onSelect: (sourceId: string) => void;
  onBack: () => void;
}

function SourcePicker({ mode, onSelect, onBack }: SourcePickerProps) {
  const [sources, setSources] = useState<ScreenSource[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSources();
  }, []);

  async function loadSources() {
    const srcs = await window.electronAPI.getSources();
    setSources(srcs);
    setLoading(false);
  }

  const screens = sources.filter((s) => s.isScreen);
  const windows = sources.filter((s) => !s.isScreen);

  const title = mode === 'screen'
    ? 'Select Screen to Capture'
    : mode === 'screenshot'
      ? 'Select Window to Capture'
      : 'Select Source to Record';

  return (
    <div className={styles.picker}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>&larr; Back</button>
        <h2 className={styles.title}>{title}</h2>
      </div>

      {loading ? (
        <div className={styles.loading}>Loading sources...</div>
      ) : (
        <>
          {screens.length > 0 && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>Screens</div>
              <div className={styles.grid}>
                {screens.map((src) => (
                  <button key={src.id} className={styles.card} onClick={() => onSelect(src.id)}>
                    <img src={src.thumbnailDataUrl} alt={src.name} className={styles.thumb} />
                    <span className={styles.name}>{src.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {mode !== 'screen' && windows.length > 0 && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>Windows</div>
              <div className={styles.grid}>
                {windows.map((src) => (
                  <button key={src.id} className={styles.card} onClick={() => onSelect(src.id)}>
                    <img src={src.thumbnailDataUrl} alt={src.name} className={styles.thumb} />
                    <span className={styles.name}>{src.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default SourcePicker;
