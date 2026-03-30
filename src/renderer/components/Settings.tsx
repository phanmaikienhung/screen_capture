import React, { useState, useEffect, useCallback } from 'react';
import type { AppSettings, HotkeyConfig } from '../../shared/types';
import styles from './Settings.module.css';

interface SettingsProps {
  onBack: () => void;
  onThemeChange: (theme: 'dark' | 'light') => void;
}

function HotkeyInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [recording, setRecording] = useState(false);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();

    const parts: string[] = [];
    if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    const key = e.key;
    if (['Control', 'Meta', 'Alt', 'Shift'].includes(key)) return;

    const keyMap: Record<string, string> = {
      ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down',
      ArrowLeft: 'Left', ArrowRight: 'Right',
      Delete: 'Delete', Backspace: 'Backspace', Escape: 'Escape',
      Enter: 'Return', Tab: 'Tab',
    };
    const mappedKey = keyMap[key] || (key.length === 1 ? key.toUpperCase() : key);
    parts.push(mappedKey);

    if (parts.length >= 2) {
      onChange(parts.join('+'));
      setRecording(false);
    }
  }, [recording, onChange]);

  return (
    <button
      className={`${styles.hotkeyBtn} ${recording ? styles.hotkeyRecording : ''}`}
      onClick={() => setRecording(!recording)}
      onKeyDown={handleKeyDown}
      onBlur={() => setRecording(false)}
      title="Click to change, then press new key combination"
    >
      {recording ? 'Press keys...' : value}
    </button>
  );
}

function Settings({ onBack, onThemeChange }: SettingsProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    const s = await window.electronAPI.getSettings();
    setSettings(s);
  }

  async function handleSave() {
    if (!settings) return;
    await window.electronAPI.setSettings(settings);
    onThemeChange(settings.theme);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function updateField<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    if (!settings) return;
    setSettings({ ...settings, [key]: value });
  }

  function updateHotkey(key: keyof HotkeyConfig, value: string) {
    if (!settings) return;
    setSettings({ ...settings, hotkeys: { ...settings.hotkeys, [key]: value } });
  }

  if (!settings) return <div>Loading...</div>;

  return (
    <div className={styles.settings}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>&larr; Back</button>
        <h2 className={styles.title}>Settings</h2>
      </div>

      {/* General */}
      <div className={styles.section}>
        <div className={styles.sectionTitle}>General</div>
        <div className={styles.field}>
          <label className={styles.label}>Save Path</label>
          <input
            type="text"
            value={settings.savePath}
            onChange={(e) => updateField('savePath', e.target.value)}
            className={styles.input}
          />
        </div>
        <div className={styles.row}>
          <div className={styles.field}>
            <label className={styles.label}>Image Format</label>
            <select value={settings.imageFormat} onChange={(e) => updateField('imageFormat', e.target.value as any)} className={styles.select}>
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
              <option value="bmp">BMP</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Quality</label>
            <input
              type="number"
              value={settings.imageQuality}
              onChange={(e) => updateField('imageQuality', Number(e.target.value))}
              min={10}
              max={100}
              className={styles.input}
            />
          </div>
        </div>
        <label className={styles.checkboxLabel}>
          <input type="checkbox" checked={settings.autoSave} onChange={(e) => updateField('autoSave', e.target.checked)} />
          Auto-save captures
        </label>
        <label className={styles.checkboxLabel}>
          <input type="checkbox" checked={settings.copyToClipboard} onChange={(e) => updateField('copyToClipboard', e.target.checked)} />
          Copy to clipboard after capture
        </label>
      </div>

      {/* Video */}
      <div className={styles.section}>
        <div className={styles.sectionTitle}>Video Recording</div>
        <div className={styles.row}>
          <div className={styles.field}>
            <label className={styles.label}>Resolution</label>
            <select value={settings.videoResolution} onChange={(e) => updateField('videoResolution', e.target.value as any)} className={styles.select}>
              <option value="native">Native</option>
              <option value="4k">4K</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>FPS</label>
            <select value={settings.videoFps} onChange={(e) => updateField('videoFps', Number(e.target.value))} className={styles.select}>
              <option value={30}>30</option>
              <option value={60}>60</option>
            </select>
          </div>
        </div>
        <div className={styles.row}>
          <div className={styles.field}>
            <label className={styles.label}>Bitrate (kbps)</label>
            <input
              type="number"
              value={settings.videoBitrate}
              onChange={(e) => updateField('videoBitrate', Number(e.target.value))}
              min={500}
              max={50000}
              className={styles.input}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Max Duration (min)</label>
            <input
              type="number"
              value={settings.videoMaxDuration}
              onChange={(e) => updateField('videoMaxDuration', Number(e.target.value))}
              min={0}
              max={240}
              className={styles.input}
            />
          </div>
        </div>
      </div>

      {/* Appearance */}
      <div className={styles.section}>
        <div className={styles.sectionTitle}>Appearance</div>
        <div className={styles.field}>
          <label className={styles.label}>Theme</label>
          <select value={settings.theme} onChange={(e) => updateField('theme', e.target.value as any)} className={styles.select}>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </div>
        <label className={styles.checkboxLabel}>
          <input type="checkbox" checked={settings.showTray} onChange={(e) => updateField('showTray', e.target.checked)} />
          Show in system tray
        </label>
      </div>

      {/* Hotkeys */}
      <div className={styles.section}>
        <div className={styles.sectionTitle}>Hotkeys</div>
        <p className={styles.hotkeyHint}>Click a shortcut to change it, then press your new key combination</p>
        <div className={styles.hotkeyList}>
          <div className={styles.hotkeyItem}>
            <span>Region Screenshot</span>
            <HotkeyInput value={settings.hotkeys.regionScreenshot} onChange={(v) => updateHotkey('regionScreenshot', v)} />
          </div>
          <div className={styles.hotkeyItem}>
            <span>Full Screenshot</span>
            <HotkeyInput value={settings.hotkeys.fullScreenshot} onChange={(v) => updateHotkey('fullScreenshot', v)} />
          </div>
          <div className={styles.hotkeyItem}>
            <span>Window Screenshot</span>
            <HotkeyInput value={settings.hotkeys.windowScreenshot} onChange={(v) => updateHotkey('windowScreenshot', v)} />
          </div>
          <div className={styles.hotkeyItem}>
            <span>Video Record</span>
            <HotkeyInput value={settings.hotkeys.videoRecord} onChange={(v) => updateHotkey('videoRecord', v)} />
          </div>
          <div className={styles.hotkeyItem}>
            <span>Scroll Capture</span>
            <HotkeyInput value={settings.hotkeys.scrollCapture} onChange={(v) => updateHotkey('scrollCapture', v)} />
          </div>
          <div className={styles.hotkeyItem}>
            <span>Schedule</span>
            <HotkeyInput value={settings.hotkeys.scheduledCapture} onChange={(v) => updateHotkey('scheduledCapture', v)} />
          </div>
        </div>
      </div>

      <button className={styles.saveBtn} onClick={handleSave}>
        {saved ? 'Saved!' : 'Save Settings'}
      </button>
    </div>
  );
}

export default Settings;
