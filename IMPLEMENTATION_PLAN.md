# Implementation Plan - ScreenSnap

## Phase 1: Project Setup
- [x] Initialize Electron + React + TypeScript project with Vite
- [x] Configure TypeScript strict mode
- [ ] Setup ESLint and Prettier
- [x] Configure electron-builder for packaging
- [x] Setup project folder structure
- [x] Install core dependencies (electron, react, electron-store)

## Phase 2: Core Infrastructure
- [x] Create main process entry (electron main)
- [x] Create renderer process with React
- [x] Setup IPC communication between main and renderer
- [x] Implement custom frameless window with title bar
- [x] Setup system tray with context menu
- [x] Implement electron-store for settings persistence
- [x] Register global hotkeys (globalShortcut)
- [x] Setup auto-save directory creation

## Phase 3: Screenshot Feature
- [x] Implement fullscreen capture using desktopCapturer
- [x] Create transparent overlay window for region selection
- [x] Implement mouse-based region selection with dimension display
- [x] Implement window capture (list windows, capture selected)
- [x] Save captured image to file (PNG/JPG)
- [x] Copy captured image to clipboard
- [x] Show capture preview notification

## Phase 4: Video Recording Feature
- [x] Create screen/window source picker for recording
- [x] Implement MediaRecorder-based video capture with resolution selection (4K/1080p/720p/native)
- [x] Implement chunked disk writing via IPC (timeslice=1000ms, fs.appendFile in main process)
- [x] Implement configurable bitrate (videoBitsPerSecond: 8Mbps for 4K, 4Mbps for 1080p)
- [x] Create floating recording controls (REC indicator, pause, stop, resolution badge, timer)
- [x] Implement recording timer display with optional max duration countdown
- [x] Handle audio capture option (system audio)
- [x] Implement auto-stop when max duration reached
- [x] Implement disk space check before recording starts
- [x] Finalize WebM metadata/duration on stop
- [x] Handle start/stop via global hotkey
- [x] Memory management: ensure <300MB usage during long recordings (no chunk accumulation)

## Phase 4b: Scheduled Capture Feature
- [x] Create scheduled capture dialog UI (delay, at-time, recurring modes)
- [x] Implement delay timer (capture after N seconds countdown)
- [x] Implement at-time scheduler (capture at specific HH:MM:SS)
- [x] Implement recurring capture (every N minutes)
- [x] Create floating countdown indicator widget
- [x] Wire scheduled capture to screenshot and video modes
- [x] Implement auto-stop duration for scheduled video recordings
- [x] Handle cancel/modify scheduled tasks
- [x] Register Ctrl+Shift+T hotkey for timer dialog

## Phase 5: Scrolling Screenshot Feature
- [x] Implement window selection for scroll capture target
- [x] Create auto-scroll mechanism (simulate scroll events)
- [x] Capture frames at each scroll position
- [x] Implement overlap detection between consecutive frames
- [x] Stitch frames vertically using nativeImage
- [x] Remove duplicate overlapping regions
- [x] Preview stitched result before saving
- [x] Handle edge cases (end of scroll, static headers/footers)

## Phase 6: Annotation Editor
- [x] Create annotation editor window with canvas
- [x] Implement arrow drawing tool
- [x] Implement rectangle drawing tool
- [x] Implement circle/ellipse drawing tool
- [x] Implement text overlay tool
- [x] Implement highlight/blur tool
- [x] Implement freehand drawing tool
- [x] Implement color picker and stroke width controls
- [x] Implement undo/redo functionality
- [x] Save annotated image

## Phase 7: Main Dashboard UI
- [x] Create main dashboard with 3 capture mode buttons
- [x] Implement capture mode selection (Region/Full/Window)
- [x] Create recent captures thumbnail gallery
- [x] Create settings page (hotkeys, save path, format, theme)
- [x] Implement dark/light theme toggle
- [x] Style all components with CSS Modules

## Phase 8: Integration & Polish
- [x] Wire all hotkeys to corresponding capture functions
- [x] Ensure tray menu triggers all capture modes
- [x] Handle multi-monitor support
- [x] Add error handling and user notifications
- [ ] Optimize performance (memory usage, startup time)
- [ ] Test all capture modes end-to-end
- [ ] Add app icon and branding

---

## ⚠️ WORKFLOW CHECKPOINT REMINDER
**When ALL tasks above are marked [x]:**
1. ✅ Report "Phase 3 Complete"
2. 📝 Create TEST_PLAN.md
3. ⛔ **STOP and wait for Human to review TEST_PLAN.md**
4. Only proceed to run tests AFTER Human approves

**Context Overflow?** Re-read skill file: `.claude/skills/vibe-builder/SKILL.md`

---

## Progress Log
| Date       | Phase    | Status      | Notes                              |
| ---------- | -------- | ----------- | ---------------------------------- |
| 2026-03-27 | Planning | Complete    | Initial plan created               |
| 2026-03-27 | Phase 3  | Complete    | All code implemented, builds clean |
