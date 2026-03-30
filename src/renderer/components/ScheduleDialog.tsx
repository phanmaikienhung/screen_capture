import React, { useState, useEffect } from 'react';
import type { ScheduledTask, CaptureMode, ScheduleMode } from '../../shared/types';
import styles from './ScheduleDialog.module.css';

interface ScheduleDialogProps {
  onBack: () => void;
}

function ScheduleDialog({ onBack }: ScheduleDialogProps) {
  const [captureType, setCaptureType] = useState<'screenshot' | 'video'>('screenshot');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('fullscreen');
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('delay');
  const [delaySeconds, setDelaySeconds] = useState(5);
  const [scheduledTime, setScheduledTime] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(5);
  const [autoStopMinutes, setAutoStopMinutes] = useState(0);
  const [activeTask, setActiveTask] = useState<{ id: string; remaining: number } | null>(null);

  useEffect(() => {
    const cleanup = window.electronAPI.onScheduleCountdown((data) => {
      setActiveTask({ id: data.taskId, remaining: data.remaining });
      if (data.remaining <= 0) {
        setActiveTask(null);
      }
    });
    return cleanup;
  }, []);

  async function handleSchedule() {
    if (scheduleMode === 'at' && !scheduledTime) {
      return;
    }
    const task: ScheduledTask = {
      id: `task_${Date.now()}`,
      captureType,
      captureMode,
      scheduleMode,
      delaySeconds,
      scheduledTime,
      intervalMinutes,
      autoStopMinutes,
      isActive: true,
    };

    await window.electronAPI.scheduleCreate(task);
    setActiveTask({ id: task.id, remaining: delaySeconds });
  }

  async function handleCancel() {
    if (activeTask) {
      await window.electronAPI.scheduleCancel(activeTask.id);
      setActiveTask(null);
    }
  }

  function formatCountdown(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  return (
    <div className={styles.dialog}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>&larr; Back</button>
        <h2 className={styles.title}>Schedule Capture</h2>
      </div>

      {activeTask && activeTask.remaining > 0 ? (
        <div className={styles.countdown}>
          <div className={styles.countdownTimer}>{formatCountdown(activeTask.remaining)}</div>
          <p className={styles.countdownLabel}>
            {captureType === 'video' ? 'Video recording' : 'Screenshot'} starting in...
          </p>
          <button className={styles.cancelScheduleBtn} onClick={handleCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          {/* Capture type */}
          <div className={styles.field}>
            <label className={styles.label}>Capture Type</label>
            <div className={styles.radioGroup}>
              <label className={styles.radioLabel}>
                <input type="radio" checked={captureType === 'screenshot'} onChange={() => setCaptureType('screenshot')} />
                <span>Screenshot</span>
              </label>
              <label className={styles.radioLabel}>
                <input type="radio" checked={captureType === 'video'} onChange={() => setCaptureType('video')} />
                <span>Video</span>
              </label>
            </div>
          </div>

          {/* Capture mode (for screenshots) */}
          {captureType === 'screenshot' && (
            <div className={styles.field}>
              <label className={styles.label}>Capture Mode</label>
              <div className={styles.radioGroup}>
                {(['fullscreen', 'region', 'window'] as CaptureMode[]).map((mode) => (
                  <label key={mode} className={styles.radioLabel}>
                    <input type="radio" checked={captureMode === mode} onChange={() => setCaptureMode(mode)} />
                    <span>{mode === 'fullscreen' ? 'Full Screen' : mode === 'region' ? 'Region' : 'Window'}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Schedule mode */}
          <div className={styles.field}>
            <label className={styles.label}>Schedule Mode</label>
            <div className={styles.modeOptions}>
              <label className={`${styles.modeOption} ${scheduleMode === 'delay' ? styles.modeActive : ''}`}>
                <input type="radio" checked={scheduleMode === 'delay'} onChange={() => setScheduleMode('delay')} hidden />
                <div className={styles.modeName}>Delay</div>
                <div className={styles.modeDesc}>Start after N seconds</div>
              </label>
              <label className={`${styles.modeOption} ${scheduleMode === 'at' ? styles.modeActive : ''}`}>
                <input type="radio" checked={scheduleMode === 'at'} onChange={() => setScheduleMode('at')} hidden />
                <div className={styles.modeName}>At Time</div>
                <div className={styles.modeDesc}>Start at specific time</div>
              </label>
              <label className={`${styles.modeOption} ${scheduleMode === 'recurring' ? styles.modeActive : ''}`}>
                <input type="radio" checked={scheduleMode === 'recurring'} onChange={() => setScheduleMode('recurring')} hidden />
                <div className={styles.modeName}>Recurring</div>
                <div className={styles.modeDesc}>Every N minutes</div>
              </label>
            </div>
          </div>

          {/* Mode-specific settings */}
          {scheduleMode === 'delay' && (
            <div className={styles.field}>
              <label className={styles.label}>Delay (seconds)</label>
              <input
                type="number"
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(Number(e.target.value))}
                min={1}
                max={3600}
                className={styles.input}
              />
            </div>
          )}
          {scheduleMode === 'at' && (
            <div className={styles.field}>
              <label className={styles.label}>Time</label>
              <input
                type="time"
                step="1"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className={styles.input}
              />
            </div>
          )}
          {scheduleMode === 'recurring' && (
            <div className={styles.field}>
              <label className={styles.label}>Interval (minutes)</label>
              <input
                type="number"
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                min={1}
                max={1440}
                className={styles.input}
              />
            </div>
          )}

          {/* Video auto-stop */}
          {captureType === 'video' && (
            <div className={styles.field}>
              <label className={styles.label}>Auto-stop after (minutes, 0=manual)</label>
              <input
                type="number"
                value={autoStopMinutes}
                onChange={(e) => setAutoStopMinutes(Number(e.target.value))}
                min={0}
                max={240}
                className={styles.input}
              />
            </div>
          )}

          <button
            className={styles.scheduleBtn}
            onClick={handleSchedule}
            disabled={scheduleMode === 'at' && !scheduledTime}
          >
            Schedule
          </button>
        </>
      )}
    </div>
  );
}

export default ScheduleDialog;
