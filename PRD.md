# Product Requirements Document - ScreenSnap

## 1. Product Overview

**ScreenSnap** is a lightweight, modern Windows desktop application for capturing screenshots, recording screen video, and taking scrolling screenshots. Built with Electron and TypeScript, it provides a clean, intuitive interface that balances powerful features with ease of use.

**Problem it solves:** Windows lacks a built-in tool that combines all three capture modes (screenshot, video recording, scrolling capture) in one simple, free application. Existing tools like ShareX are overly complex, and Snagit is paid.

## 2. Goals & Objectives

- **Primary goal:** Provide a simple, all-in-one screen capture tool for Windows
- **Success metrics:** Fast startup (<2s), capture in <500ms, minimal memory footprint (<100MB)
- **Key differentiators:**
  - All 3 capture modes in one clean app
  - Simple UI (unlike ShareX's complexity)
  - Free and lightweight (unlike Snagit)
  - Built-in annotation editor
  - System tray for quick access

## 3. Target Users

- **User 1: Content Creator** - Needs quick screenshots and screen recordings for tutorials, documentation, blog posts. Pain point: switching between multiple tools.
- **User 2: Developer/QA** - Needs to capture bugs, long page screenshots, and screen recordings for bug reports. Pain point: scrolling captures require separate tools.
- **User 3: General User** - Needs simple screenshot capture with basic annotation. Pain point: Windows Snipping Tool lacks video and scrolling features.

## 4. Features & Requirements

### Core Features (MVP)
- [x] **F1: Region Screenshot** - Select a region on screen and capture it as PNG/JPG
- [x] **F2: Full Screen Screenshot** - Capture entire screen with one click/hotkey
- [x] **F3: Window Screenshot** - Capture a specific application window
- [x] **F4: Screen Video Recording** - Record screen area as MP4/WebM with audio option, supports 4K resolution and up to 4-hour recordings
- [x] **F4a: 4K Video Support** - Capture at native 4K (3840x2160) resolution with configurable bitrate
- [x] **F4b: Long Duration Recording** - Stream chunks to disk to avoid memory overflow, supporting 4+ hour recordings
- [x] **F4c: Scheduled Capture** - Timer to schedule screenshot or video recording (delay start, auto-stop after duration, recurring)
- [x] **F5: Scrolling Screenshot** - Auto-scroll and capture a long page/document, stitching into one image
- [x] **F6: Basic Annotation** - Draw arrows, rectangles, text, and highlight on captured images
- [x] **F7: Global Hotkeys** - Capture from anywhere using keyboard shortcuts
- [x] **F8: System Tray** - Run in background with quick-access tray menu
- [x] **F9: Auto-save & Clipboard** - Auto-save to folder and copy to clipboard

### Nice-to-have (Post-MVP)
- [ ] GIF recording
- [ ] OCR text extraction from screenshots
- [ ] Cloud upload integration
- [ ] Capture history gallery

## 5. User Flows

### Main Capture Flow
```
[App in Tray] → [Hotkey/Click] → [Select Mode] → [Capture] → [Preview/Edit] → [Save/Copy]
                                       │
                                 ┌─────┼──────┐
                                 ▼     ▼      ▼
                             [Region] [Full] [Window]
                                 │     │      │
                                 └─────┼──────┘
                                       ▼
                                [Annotation Editor]
                                       │
                                 ┌─────┼──────┐
                                 ▼     ▼      ▼
                              [Save] [Copy] [Share]
```

### Video Recording Flow
```
[Select Area] → [Configure: audio/fps/resolution/bitrate]
       │
  [Optional: Set Timer]
       │            ┌──────────────────────────┐
       ├── Direct ──► [Start Recording Now]     │
       │            └──────────────────────────┘
       │            ┌──────────────────────────┐
       └── Timer ───► [Wait for scheduled time] │
                    └───────────┬──────────────┘
                                ▼
                     [Recording... (chunks → disk)]
                          │           │
                     [4K stream]  [Timer auto-stop?]
                          │           │
                  [Stop via Hotkey/Button/Timer]
                          │
                   [Merge chunks → final file]
                          │
                   [Save as MP4/WebM]
```

### Scheduled Capture Flow
```
[Open Timer Dialog] → [Select capture type]
         │
    ┌────┼──────────────────┐
    ▼    ▼                  ▼
[Delay] [At specific time] [Recurring]
    │    │                  │
    └────┼──────────────────┘
         ▼
   [Countdown display]
         │
   [Auto-trigger capture]
         │
   [For video: optional auto-stop duration]
```

### Scrolling Capture Flow
```
[Activate Scroll Capture] → [Select Window/Area]
         │
    [Auto-scroll + Capture frames]
         │
    [Detect overlap between frames]
         │
    [Stitch frames into single image]
         │
    [Preview stitched result] → [Edit/Save]
```

## 6. Wireframes

### Main Window (Compact Dashboard)
```
┌─────────────────────────────────────────────┐
│  ScreenSnap                        [─][□][×] │
├─────────────────────────────────────────────┤
│                                             │
│   ┌─────────┐ ┌─────────┐ ┌─────────┐     │
│   │   📷    │ │   🎥    │ │   📜    │     │
│   │         │ │         │ │         │     │
│   │ Screen  │ │  Video  │ │ Scroll  │     │
│   │ Capture │ │ Record  │ │ Capture │     │
│   └─────────┘ └─────────┘ └─────────┘     │
│                                             │
│   Capture Mode:                             │
│   (●) Region  ( ) Full Screen  ( ) Window   │
│                                             │
│   ┌─────────────────────────────────────┐   │
│   │  [ Capture ]                        │   │
│   └─────────────────────────────────────┘   │
│                                             │
│   Recent Captures:                          │
│   ┌────┐ ┌────┐ ┌────┐ ┌────┐             │
│   │ t1 │ │ t2 │ │ t3 │ │ t4 │             │
│   └────┘ └────┘ └────┘ └────┘             │
│                                             │
├─────────────────────────────────────────────┤
│  Hotkeys: Ctrl+Shift+S (Screenshot)        │
│           Ctrl+Shift+V (Video)              │
│           Ctrl+Shift+C (Scroll)             │
└─────────────────────────────────────────────┘
```

### Region Selection Overlay
```
┌─────────────────────────────────────────────┐
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ ░░░░░░┌────────────────────┐░░░░░░░░░░░░░░ │
│ ░░░░░░│                    │░░░░░░░░░░░░░░ │
│ ░░░░░░│  Selected Region   │░░░░░░░░░░░░░░ │
│ ░░░░░░│  (clear area)      │░░░░░░░░░░░░░░ │
│ ░░░░░░│                    │░░░░░░░░░░░░░░ │
│ ░░░░░░└────────────────────┘░░░░░░░░░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░░░░░  800 x 450  ░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
└─────────────────────────────────────────────┘
```

### Annotation Editor
```
┌─────────────────────────────────────────────┐
│  Edit Screenshot                   [─][□][×] │
├───┬─────────────────────────────────────────┤
│ T │                                         │
│ → │                                         │
│ □ │      [Captured Image Preview]           │
│ ○ │                                         │
│ ─ │                                         │
│ H │                                         │
│ 🖊│                                         │
├───┴─────────────────────────────────────────┤
│ [Save] [Copy to Clipboard] [Discard]        │
└─────────────────────────────────────────────┘

Toolbar: T=Text, →=Arrow, □=Rectangle, ○=Circle,
         ─=Line, H=Highlight, 🖊=Freehand
```

### Video Recording Controls (Floating)
```
┌───────────────────────────────────────┐
│  ● REC  00:05:23 / 04:00:00  [⏸][⏹] │
│  4K  ■ 8000kbps  🔊 Audio On         │
└───────────────────────────────────────┘
```

### Video Recording Settings Panel
```
┌─────────────────────────────────────────────┐
│  Video Recording Settings                    │
├─────────────────────────────────────────────┤
│                                             │
│  Resolution: [Native ▼] (4K/1080p/720p)    │
│  FPS:        [30 ▼]    (30/60)             │
│  Bitrate:    [8000] kbps                    │
│  Audio:      [✓] System Audio               │
│  Format:     [WebM ▼]  (WebM/MP4)          │
│  Max Duration: [0] min (0=unlimited)        │
│                                             │
│  ┌─────────────────────────────────────┐   │
│  │  [ Start Recording ]                │   │
│  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────┘
```

### Timer/Scheduled Capture Dialog
```
┌─────────────────────────────────────────────┐
│  Schedule Capture                    [×]     │
├─────────────────────────────────────────────┤
│                                             │
│  Capture Type: (●) Screenshot ( ) Video     │
│                                             │
│  Schedule Mode:                             │
│  (●) Delay      - Start after [__] seconds  │
│  ( ) At Time    - Start at [HH:MM:SS]       │
│  ( ) Recurring  - Every [__] minutes         │
│                                             │
│  ── Video Options (if video selected) ──    │
│  Auto-stop after: [__] minutes (0=manual)   │
│                                             │
│  ┌─────────────────────────────────────┐   │
│  │  [ Schedule ]          [ Cancel ]   │   │
│  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────┘

── Active Timer Indicator (floating) ──
┌──────────────────────────────┐
│  ⏱ Starting in: 00:00:15     │
│  Type: Video (4K, 30min)     │
│  [ Cancel ]                  │
└──────────────────────────────┘
```

## 7. Data Models

### Settings Schema
```
┌───────────────────────────┐
│    Settings               │
├───────────────────────────┤
│ savePath: string          │
│ format: string            │
│ quality: number           │
│ hotkeys: object           │
│ autoSave: bool            │
│ copyClipboard: bool       │
│ videoFps: number (30/60)  │
│ videoFormat: string       │
│ videoResolution: string   │  ← 'native' | '4k' | '1080p' | '720p'
│ videoBitrate: number      │  ← kbps (default 8000 for 4K)
│ videoChunkInterval: number│  ← ms between disk writes (default 1000)
│ videoMaxDuration: number  │  ← max recording mins (0=unlimited, max 240)
│ showTray: bool            │
└───────────────────────────┘
```

### Scheduled Capture
```
┌───────────────────────────┐
│    ScheduledTask          │
├───────────────────────────┤
│ id: string                │
│ type: 'screenshot'|'video'│
│ mode: 'delay'|'at'|'recurring'│
│ delaySeconds: number      │  ← for delay mode
│ scheduledTime: Date       │  ← for 'at' mode
│ intervalMinutes: number   │  ← for recurring mode
│ captureConfig: object     │  ← region, fullscreen, etc.
│ autoStopMinutes: number   │  ← for video: auto-stop after N min
│ isActive: bool            │
└───────────────────────────┘
```

### Capture History
```
┌────────────────────┐
│  CaptureRecord     │
├────────────────────┤
│ id: string         │
│ type: CaptureType  │
│ filePath: string   │
│ thumbnail: string  │
│ timestamp: Date    │
│ dimensions: Size   │
└────────────────────┘
```

CaptureType: 'screenshot' | 'video' | 'scrolling'

## 8. Technical Architecture

### System Diagram
```
┌──────────────────────────────────────────────┐
│                 Electron App                  │
│  ┌──────────┐    ┌───────────────────────┐   │
│  │  Main    │    │   Renderer Process    │   │
│  │ Process  │◄──►│                       │   │
│  │          │    │  ┌─────────────────┐  │   │
│  │ -Hotkeys │    │  │  React UI       │  │   │
│  │ -Tray    │    │  │  - Dashboard    │  │   │
│  │ -Screen  │    │  │  - Annotation   │  │   │
│  │  Capture │    │  │  - Settings     │  │   │
│  │ -File I/O│    │  └─────────────────┘  │   │
│  └──────────┘    │                       │   │
│                  │  ┌─────────────────┐  │   │
│                  │  │ Capture Engine  │  │   │
│                  │  │ -desktopCapture │  │   │
│                  │  │ -MediaRecorder  │  │   │
│                  │  │ -ScrollCapture  │  │   │
│                  │  └─────────────────┘  │   │
│                  └───────────────────────┘   │
│                                              │
│  ┌──────────────────────────────────────┐    │
│  │         Native Modules               │    │
│  │  - screenshot-desktop (native cap)   │    │
│  │  - sharp (image processing)          │    │
│  │  - electron-store (settings)         │    │
│  └──────────────────────────────────────┘    │
└──────────────────────────────────────────────┘
         │
         ▼
   [Local File System]
   - Screenshots (PNG/JPG)
   - Videos (WebM/MP4)
   - Settings (JSON)
```

### Tech Stack
- **Language**: TypeScript (strict mode)
- **Framework**: Electron 33+ with React 18 (renderer)
- **Build Tool**: Vite + electron-builder
- **UI**: React + CSS Modules (minimal dependencies)
- **Image Processing**: sharp (for stitching/resizing)
- **Screen Capture**: Electron desktopCapturer API
- **Video Recording**: MediaRecorder API (WebM)
- **Settings**: electron-store
- **Canvas**: HTML5 Canvas API (for annotation)

### No Docker Required
This is a standalone desktop application - no server-side services needed.

### Video Recording Architecture (4K + Long Duration)
```
[desktopCapturer] → [getUserMedia 4K stream]
        │
        ▼
[MediaRecorder]
  - videoBitsPerSecond: 8000000 (4K) / 4000000 (1080p)
  - mimeType: 'video/webm;codecs=vp9'
  - start(timeslice: 1000)  ← flush every 1 second
        │
        ▼ (ondataavailable every 1s)
[Renderer: Blob chunk]
        │
        ▼ (IPC to Main process)
[Main Process: fs.appendFile()]  ← stream to disk, NOT accumulate in memory
        │
        ▼ (on stop)
[Finalize WebM headers / fix duration metadata]
```

**Key design decisions for 4K + 4-hour recording:**
1. **Chunked disk writing**: Use `timeslice` param in `MediaRecorder.start(1000)` to flush data every 1 second. Send each chunk via IPC to main process for `fs.appendFile()` — avoids accumulating GB of data in renderer memory.
2. **4K resolution**: Request `{ width: 3840, height: 2160 }` constraints from `getUserMedia`. Fall back to native resolution if 4K not available.
3. **Bitrate control**: Default 8 Mbps for 4K (approx 3.5 GB/hour), configurable by user.
4. **Duration guard**: Optional max duration with countdown. Auto-stop when limit reached.
5. **Disk space check**: Warn user if estimated file size exceeds available disk space before recording.
6. **Memory target**: Keep memory usage <300MB even during 4-hour 4K recording by never storing chunks in renderer.

## 9. Hotkey Configuration (Default)

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+S` | Region screenshot |
| `Ctrl+Shift+F` | Fullscreen screenshot |
| `Ctrl+Shift+W` | Window screenshot |
| `Ctrl+Shift+V` | Start/Stop video recording |
| `Ctrl+Shift+C` | Scrolling capture |
| `Ctrl+Shift+T` | Open scheduled capture dialog |
| `Escape` | Cancel current capture |

## 10. UI/UX Guidelines

- **Theme**: Dark mode by default with light mode option
- **Colors**: Primary #6C5CE7 (purple), Background #1a1a2e, Surface #16213e
- **Typography**: System font (Segoe UI on Windows)
- **Window**: Frameless with custom title bar
- **Animations**: Subtle fade/slide transitions
- **Tray Icon**: Simple camera icon with context menu

## 11. File Output

| Type | Default Format | Options |
| --- | --- | --- |
| Screenshot | PNG | PNG, JPG, BMP |
| Video | WebM | WebM, MP4 |
| Scrolling | PNG | PNG, JPG |

Default save path: `~/Pictures/ScreenSnap/`

## 12. Research Sources
- [Electron desktopCapturer API](https://www.electronjs.org/docs/latest/api/desktop-capturer): Core API for screen capture
- [Electron globalShortcut](https://www.electronjs.org/docs/latest/api/global-shortcut): Global hotkey registration
- [ShareX scrolling capture](https://getsharex.com/docs/scrolling-screenshot): Reference for scroll capture UX
- [sharp npm](https://github.com/lovell/sharp/issues/699): Image stitching for scroll capture
- [Fireship Electron tutorial](https://fireship.io/lessons/electron-screen-recorder-project-tutorial/): Screen recorder reference
