import { BrowserWindow } from 'electron';
import { getMainWindow } from './windows';
import { triggerCapture } from './hotkeys';
import { IPC_CHANNELS } from '../shared/types';
import type { ScheduledTask } from '../shared/types';

const activeTasks: Map<string, { task: ScheduledTask; timerId: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>; firstTimerId?: ReturnType<typeof setTimeout> }> = new Map();
const countdownIntervals: Map<string, ReturnType<typeof setInterval>> = new Map();

export function createScheduledTask(task: ScheduledTask): void {
  cancelScheduledTask(task.id);

  switch (task.scheduleMode) {
    case 'delay':
      scheduleDelay(task);
      break;
    case 'at':
      scheduleAtTime(task);
      break;
    case 'recurring':
      scheduleRecurring(task);
      break;
  }
}

function scheduleDelay(task: ScheduledTask): void {
  const delayMs = task.delaySeconds * 1000;
  const startTime = Date.now();

  // Countdown updates
  const countdownId = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const remaining = Math.max(0, delayMs - elapsed);
    sendCountdown(task.id, Math.ceil(remaining / 1000));

    if (remaining <= 0) {
      clearInterval(countdownId);
      countdownIntervals.delete(task.id);
    }
  }, 500);
  countdownIntervals.set(task.id, countdownId);

  const timerId = setTimeout(() => {
    executeTask(task);
    activeTasks.delete(task.id);
  }, delayMs);

  activeTasks.set(task.id, { task, timerId });
}

function scheduleAtTime(task: ScheduledTask): void {
  // Parse time string like "14:30" or "14:30:00" into today's date
  let targetTime: number;
  const parsed = new Date(task.scheduledTime).getTime();
  if (isNaN(parsed)) {
    // Bare time string: construct a Date from today + time
    const [h, m, s] = task.scheduledTime.split(':').map(Number);
    const target = new Date();
    target.setHours(h || 0, m || 0, s || 0, 0);
    // If the time has already passed today, schedule for tomorrow
    if (target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }
    targetTime = target.getTime();
  } else {
    targetTime = parsed;
  }
  const now = Date.now();
  const delayMs = Math.max(0, targetTime - now);

  // Countdown updates
  const countdownId = setInterval(() => {
    const remaining = Math.max(0, targetTime - Date.now());
    sendCountdown(task.id, Math.ceil(remaining / 1000));

    if (remaining <= 0) {
      clearInterval(countdownId);
      countdownIntervals.delete(task.id);
    }
  }, 500);
  countdownIntervals.set(task.id, countdownId);

  const timerId = setTimeout(() => {
    executeTask(task);
    activeTasks.delete(task.id);
  }, delayMs);

  activeTasks.set(task.id, { task, timerId });
}

function scheduleRecurring(task: ScheduledTask): void {
  const intervalMs = task.intervalMinutes * 60 * 1000;

  // Then set recurring
  const recurringId = setInterval(() => {
    executeTask(task);
  }, intervalMs);

  // Execute first one immediately after a short delay
  const firstTimerId = setTimeout(() => {
    executeTask(task);
  }, 1000);

  activeTasks.set(task.id, {
    task,
    timerId: recurringId,
    firstTimerId,
  });
}

function executeTask(task: ScheduledTask): void {
  const mainWin = getMainWindow();

  // Send trigger event to renderer
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send(IPC_CHANNELS.SCHEDULE_TRIGGER, task);
  }

  // Also directly trigger capture for screenshot types
  if (task.captureType === 'screenshot') {
    const action = task.captureMode === 'fullscreen' ? 'fullscreen' : task.captureMode === 'region' ? 'region' : 'window';
    triggerCapture(action);
  }
  // For video, the renderer will handle start/stop via the trigger event
}

export function cancelScheduledTask(taskId: string): void {
  const entry = activeTasks.get(taskId);
  if (entry) {
    clearTimeout(entry.timerId as ReturnType<typeof setTimeout>);
    clearInterval(entry.timerId as ReturnType<typeof setInterval>);
    if (entry.firstTimerId) {
      clearTimeout(entry.firstTimerId);
    }
    activeTasks.delete(taskId);
  }

  const countdownId = countdownIntervals.get(taskId);
  if (countdownId) {
    clearInterval(countdownId);
    countdownIntervals.delete(taskId);
  }
}

export function getActiveTasks(): ScheduledTask[] {
  return Array.from(activeTasks.values()).map((e) => e.task);
}

function sendCountdown(taskId: string, remaining: number): void {
  const mainWin = getMainWindow();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send(IPC_CHANNELS.SCHEDULE_COUNTDOWN, { taskId, remaining });
  }
}
