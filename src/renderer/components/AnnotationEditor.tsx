import React, { useRef, useState, useEffect, useCallback } from 'react';
import type { AnnotationTool } from '../../shared/types';
import styles from './AnnotationEditor.module.css';

interface AnnotationEditorProps {
  imagePath: string;
  onBack: () => void;
}

interface DrawAction {
  tool: AnnotationTool;
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
  text?: string;
}

// ── Geometry helpers ───────────────────────────────────────────────

function ptSegDist(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function hitTest(action: DrawAction, point: { x: number; y: number }): boolean {
  const threshold = Math.max(14, action.strokeWidth + 6);
  const pts = action.points;
  if (pts.length === 0) return false;

  switch (action.tool) {
    case 'arrow':
    case 'line': {
      if (pts.length < 2) return false;
      return ptSegDist(point, pts[0], pts[pts.length - 1]) < threshold;
    }
    case 'rectangle': {
      if (pts.length < 2) return false;
      const x = Math.min(pts[0].x, pts[1].x);
      const y = Math.min(pts[0].y, pts[1].y);
      const w = Math.abs(pts[1].x - pts[0].x);
      const h = Math.abs(pts[1].y - pts[0].y);
      const tl = { x, y };
      const tr = { x: x + w, y };
      const br = { x: x + w, y: y + h };
      const bl = { x, y: y + h };
      return (
        ptSegDist(point, tl, tr) < threshold ||
        ptSegDist(point, tr, br) < threshold ||
        ptSegDist(point, br, bl) < threshold ||
        ptSegDist(point, bl, tl) < threshold
      );
    }
    case 'circle': {
      if (pts.length < 2) return false;
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      const rx = Math.abs(pts[1].x - pts[0].x) / 2;
      const ry = Math.abs(pts[1].y - pts[0].y) / 2;
      if (rx < 1 || ry < 1) return false;
      const norm = Math.sqrt(((point.x - cx) / rx) ** 2 + ((point.y - cy) / ry) ** 2);
      return Math.abs(norm - 1) < threshold / Math.max(rx, ry);
    }
    case 'freehand': {
      for (let i = 1; i < pts.length; i++) {
        if (ptSegDist(point, pts[i - 1], pts[i]) < threshold) return true;
      }
      return false;
    }
    case 'text': {
      const fontSize = action.strokeWidth * 6;
      const textWidth = (action.text?.length || 1) * fontSize * 0.6;
      return (
        point.x >= pts[0].x - 6 &&
        point.x <= pts[0].x + textWidth + 6 &&
        point.y >= pts[0].y - fontSize - 6 &&
        point.y <= pts[0].y + 6
      );
    }
    case 'highlight': {
      if (pts.length < 2) return false;
      const hx = Math.min(pts[0].x, pts[1].x);
      const hy = Math.min(pts[0].y, pts[1].y);
      const hw = Math.abs(pts[1].x - pts[0].x);
      const hh = Math.abs(pts[1].y - pts[0].y);
      return point.x >= hx && point.x <= hx + hw && point.y >= hy && point.y <= hy + hh;
    }
    case 'step': {
      // Step is a circle centered at pts[0] with radius based on strokeWidth
      const radius = action.strokeWidth * 2.5;
      const dist = Math.hypot(point.x - pts[0].x, point.y - pts[0].y);
      return dist <= radius + 6;
    }
    default:
      return false;
  }
}

function getBBox(action: DrawAction): { x: number; y: number; w: number; h: number } | null {
  const pts = action.points;
  if (pts.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (action.tool === 'text' && action.text) {
    const fontSize = action.strokeWidth * 6;
    maxX = Math.max(maxX, minX + action.text.length * fontSize * 0.6);
    minY = Math.min(minY, maxY - fontSize);
  }
  if (action.tool === 'step') {
    const radius = action.strokeWidth * 2.5;
    minX = pts[0].x - radius;
    minY = pts[0].y - radius;
    maxX = pts[0].x + radius;
    maxY = pts[0].y + radius;
  }
  const pad = action.strokeWidth + 10;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

// ── Drawing helper ─────────────────────────────────────────────────

function drawActionOnCtx(ctx: CanvasRenderingContext2D, action: DrawAction) {
  ctx.save();
  ctx.strokeStyle = action.color;
  ctx.fillStyle = action.color;
  ctx.lineWidth = action.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const pts = action.points;
  if (pts.length < 1) {
    ctx.restore();
    return;
  }

  switch (action.tool) {
    case 'arrow': {
      if (pts.length < 2) break;
      const start = pts[0];
      const end = pts[pts.length - 1];
      const lineLen = Math.hypot(end.x - start.x, end.y - start.y);
      if (lineLen < 1) break;
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      // Arrowhead proportional to strokeWidth and line length
      const headLen = Math.max(
        action.strokeWidth * 3,
        Math.min(lineLen * 0.3, action.strokeWidth * 6 + 12),
      );
      const headHalfW = action.strokeWidth * 1.8;
      // Base of arrowhead (line stops here)
      const baseX = end.x - headLen * Math.cos(angle);
      const baseY = end.y - headLen * Math.sin(angle);
      // Draw shaft – stops at arrowhead base for clean joint
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(baseX, baseY);
      ctx.stroke();
      // Draw filled arrowhead triangle
      const perpX = Math.cos(angle + Math.PI / 2);
      const perpY = Math.sin(angle + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(baseX + headHalfW * perpX, baseY + headHalfW * perpY);
      ctx.lineTo(baseX - headHalfW * perpX, baseY - headHalfW * perpY);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'rectangle': {
      if (pts.length < 2) break;
      const x = Math.min(pts[0].x, pts[1].x);
      const y = Math.min(pts[0].y, pts[1].y);
      const w = Math.abs(pts[1].x - pts[0].x);
      const h = Math.abs(pts[1].y - pts[0].y);
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case 'circle': {
      if (pts.length < 2) break;
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      const rx = Math.abs(pts[1].x - pts[0].x) / 2;
      const ry = Math.abs(pts[1].y - pts[0].y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'line': {
      if (pts.length < 2) break;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
      break;
    }
    case 'freehand': {
      if (pts.length < 2) break;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      break;
    }
    case 'highlight': {
      if (pts.length < 2) break;
      ctx.globalAlpha = 0.3;
      const hx = Math.min(pts[0].x, pts[1].x);
      const hy = Math.min(pts[0].y, pts[1].y);
      const hw = Math.abs(pts[1].x - pts[0].x);
      const hh = Math.abs(pts[1].y - pts[0].y);
      ctx.fillRect(hx, hy, hw, hh);
      ctx.globalAlpha = 1;
      break;
    }
    case 'text': {
      if (action.text) {
        ctx.font = `${action.strokeWidth * 6}px Segoe UI`;
        ctx.fillText(action.text, pts[0].x, pts[0].y);
      }
      break;
    }
    case 'step': {
      // Numbered step marker: filled circle with number inside
      const radius = action.strokeWidth * 2.5;
      const cx = pts[0].x;
      const cy = pts[0].y;

      // Outer ring (white border for contrast)
      ctx.beginPath();
      ctx.arc(cx, cy, radius + Math.max(2, action.strokeWidth * 0.3), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Filled colored circle
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = action.color;
      ctx.fill();

      // Number text in white, centered
      const num = action.text || '1';
      const fontSize = radius * 1.2;
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${fontSize}px Segoe UI, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(num, cx, cy + fontSize * 0.05);
      break;
    }
  }
  ctx.restore();
}

// ── Component ──────────────────────────────────────────────────────

function AnnotationEditor({ imagePath, onBack }: AnnotationEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [tool, setTool] = useState<AnnotationTool>('arrow');
  const [color, setColor] = useState('#e74c3c');
  const [strokeWidth, setStrokeWidth] = useState(9);
  const [isDrawing, setIsDrawing] = useState(false);
  const [actions, setActions] = useState<DrawAction[]>([]);
  const [currentPoints, setCurrentPoints] = useState<{ x: number; y: number }[]>([]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  // Text tool
  const [textInput, setTextInput] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const [textPos, setTextPos] = useState({ x: 0, y: 0 });

  // Selection
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  // Zoom
  const [zoom, setZoom] = useState(1);

  // Step counter (auto-incrementing 1, 2, 3...)
  const [stepCounter, setStepCounter] = useState(1);

  // ── Load image ─────────────────────────────────────────────────

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setImage(img);
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = img.width;
        canvas.height = img.height;
        redraw(img, [], null);
      }
      // Fit image to container
      if (containerRef.current) {
        const cw = containerRef.current.clientWidth - 32;
        const ch = containerRef.current.clientHeight - 32;
        const fit = Math.min(cw / img.width, ch / img.height, 1);
        setZoom(fit);
      }
    };
    if (imagePath.startsWith('data:') || imagePath.startsWith('http')) {
      img.src = imagePath;
    } else {
      window.electronAPI.readImage(imagePath).then((dataUrl) => {
        if (dataUrl) img.src = dataUrl;
      });
    }
  }, [imagePath]);

  // ── Redraw on state change ─────────────────────────────────────

  useEffect(() => {
    if (image) redraw(image, actions, selectedIndex);
  }, [actions, image, selectedIndex]);

  // ── Keyboard shortcuts ─────────────────────────────────────────

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (showTextInput) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIndex !== null) {
          e.preventDefault();
          setActions((prev) => prev.filter((_, i) => i !== selectedIndex));
          setSelectedIndex(null);
        }
      }
      if (e.key === 'Escape') {
        setSelectedIndex(null);
        setShowTextInput(false);
      }
      if (e.ctrlKey && e.key === 'z') {
        e.preventDefault();
        setActions((prev) => prev.slice(0, -1));
        setSelectedIndex(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedIndex, showTextInput]);

  // ── Mouse wheel zoom (Ctrl + scroll) ──────────────────────────

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        setZoom((prev) => Math.max(0.05, Math.min(8, prev * factor)));
      }
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  // ── Canvas drawing ─────────────────────────────────────────────

  function redraw(img: HTMLImageElement, drawActions: DrawAction[], selIdx: number | null) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    for (const action of drawActions) {
      drawActionOnCtx(ctx, action);
    }

    // Selection indicator
    if (selIdx !== null && selIdx < drawActions.length) {
      const bbox = getBBox(drawActions[selIdx]);
      if (bbox) {
        ctx.save();
        ctx.strokeStyle = '#4dabf7';
        ctx.lineWidth = 2 / zoom; // keep visual size constant regardless of zoom
        ctx.setLineDash([8 / zoom, 5 / zoom]);
        ctx.strokeRect(bbox.x, bbox.y, bbox.w, bbox.h);
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }

  // ── Mouse-to-canvas coordinate mapping ─────────────────────────

  function getCanvasPos(e: React.MouseEvent): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  // ── Mouse handlers ─────────────────────────────────────────────

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      const pos = getCanvasPos(e);

      if (tool === 'select') {
        // Hit-test in reverse order (topmost first)
        let found = -1;
        for (let i = actions.length - 1; i >= 0; i--) {
          if (hitTest(actions[i], pos)) {
            found = i;
            break;
          }
        }
        if (found >= 0) {
          setSelectedIndex(found);
          setDragStart(pos);
          setIsDrawing(true);
        } else {
          setSelectedIndex(null);
          setDragStart(null);
        }
        return;
      }

      setSelectedIndex(null);

      if (tool === 'text') {
        setTextPos(pos);
        setShowTextInput(true);
        return;
      }

      if (tool === 'step') {
        // Place a numbered step marker at click position (no drag needed)
        setActions((prev) => [
          ...prev,
          {
            tool: 'step',
            points: [pos],
            color,
            strokeWidth,
            text: String(stepCounter),
          },
        ]);
        setStepCounter((n) => n + 1);
        return;
      }

      setIsDrawing(true);
      setCurrentPoints([pos]);
    },
    [tool, actions, color, strokeWidth, stepCounter],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDrawing) return;
      const pos = getCanvasPos(e);

      // Dragging a selected element
      if (tool === 'select' && selectedIndex !== null && dragStart) {
        const dx = pos.x - dragStart.x;
        const dy = pos.y - dragStart.y;
        setDragStart(pos);
        setActions((prev) =>
          prev.map((a, i) =>
            i === selectedIndex
              ? { ...a, points: a.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
              : a,
          ),
        );
        return;
      }

      if (tool === 'freehand') {
        setCurrentPoints((prev) => [...prev, pos]);
      } else {
        setCurrentPoints((prev) => [prev[0], pos]);
      }

      // Live preview
      if (image) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        redraw(image, actions, selectedIndex);
        const liveAction: DrawAction = {
          tool,
          points: tool === 'freehand' ? [...currentPoints, pos] : [currentPoints[0], pos],
          color,
          strokeWidth,
        };
        drawActionOnCtx(ctx, liveAction);
      }
    },
    [isDrawing, tool, color, strokeWidth, actions, image, currentPoints, selectedIndex, dragStart],
  );

  const handleMouseUp = useCallback(() => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setDragStart(null);

    if (tool === 'select') return;

    if (currentPoints.length >= 2) {
      setActions((prev) => [...prev, { tool, points: currentPoints, color, strokeWidth }]);
    }
    setCurrentPoints([]);
  }, [isDrawing, currentPoints, tool, color, strokeWidth]);

  // ── Text tool ──────────────────────────────────────────────────

  function handleTextSubmit() {
    if (textInput.trim()) {
      setActions((prev) => [
        ...prev,
        { tool: 'text', points: [textPos], color, strokeWidth, text: textInput },
      ]);
    }
    setShowTextInput(false);
    setTextInput('');
  }

  // ── Actions ────────────────────────────────────────────────────

  function handleUndo() {
    setActions((prev) => prev.slice(0, -1));
    setSelectedIndex(null);
  }

  function handleDeleteSelected() {
    if (selectedIndex !== null) {
      setActions((prev) => prev.filter((_, i) => i !== selectedIndex));
      setSelectedIndex(null);
    }
  }

  async function handleSave() {
    setSelectedIndex(null);
    await new Promise((r) => setTimeout(r, 50));
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    redraw(image, actions, null);
    const dataUrl = canvas.toDataURL('image/png');
    await window.electronAPI.saveAnnotated(imagePath, dataUrl);
    onBack();
  }

  async function handleCopyClipboard() {
    setSelectedIndex(null);
    await new Promise((r) => setTimeout(r, 50));
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    redraw(image, actions, null);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (blob) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } catch {
        // fallback
      }
    }
  }

  // ── Zoom controls ──────────────────────────────────────────────

  function handleZoomIn() {
    setZoom((prev) => Math.min(8, prev * 1.25));
  }
  function handleZoomOut() {
    setZoom((prev) => Math.max(0.05, prev / 1.25));
  }
  function handleZoomFit() {
    if (image && containerRef.current) {
      const cw = containerRef.current.clientWidth - 32;
      const ch = containerRef.current.clientHeight - 32;
      const fit = Math.min(cw / image.width, ch / image.height, 1);
      setZoom(fit);
    }
  }
  function handleZoom100() {
    setZoom(1);
  }

  // ── Toolbar config ─────────────────────────────────────────────

  const toolList: { id: AnnotationTool; label: string }[] = [
    { id: 'select', label: 'Select' },
    { id: 'arrow', label: 'Arrow' },
    { id: 'rectangle', label: 'Rect' },
    { id: 'circle', label: 'Circle' },
    { id: 'line', label: 'Line' },
    { id: 'text', label: 'Text' },
    { id: 'step', label: 'Step #' },
    { id: 'highlight', label: 'Highlight' },
    { id: 'freehand', label: 'Draw' },
  ];

  const colors = [
    '#e74c3c',
    '#3498db',
    '#2ecc71',
    '#f39c12',
    '#9b59b6',
    '#1abc9c',
    '#ffffff',
    '#000000',
  ];

  const canvasStyle: React.CSSProperties = image
    ? {
        width: image.width * zoom,
        height: image.height * zoom,
        cursor:
          tool === 'select'
            ? selectedIndex !== null
              ? 'move'
              : 'default'
            : 'crosshair',
      }
    : {};

  // ── Render ─────────────────────────────────────────────────────

  return (
    <div className={styles.editor}>
      {/* Header with window controls */}
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>
          &larr; Back
        </button>
        <h2 className={styles.title}>Edit</h2>
        <div className={styles.headerActions}>
          {selectedIndex !== null && (
            <button className={styles.deleteBtn} onClick={handleDeleteSelected}>
              Delete
            </button>
          )}
          <button className={styles.undoBtn} onClick={handleUndo} disabled={actions.length === 0}>
            Undo
          </button>
        </div>
        <div className={styles.winControls}>
          <button className={styles.winBtn} onClick={() => window.electronAPI.minimizeToTray()} title="Minimize">&#x2500;</button>
          <button className={styles.winBtn} onClick={() => window.electronAPI.maximizeToggle()} title="Maximize">{'\u25A1'}</button>
          <button className={`${styles.winBtn} ${styles.winCloseBtn}`} onClick={() => window.electronAPI.closeApp()} title="Close">&#x2715;</button>
        </div>
      </div>

      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.toolGroup}>
          {toolList.map((t) => (
            <button
              key={t.id}
              className={`${styles.toolBtn} ${tool === t.id ? styles.activeTool : ''}`}
              onClick={() => {
                setTool(t.id);
                setSelectedIndex(null);
              }}
              title={t.label}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className={styles.separator} />
        <div className={styles.toolGroup}>
          {colors.map((c) => (
            <button
              key={c}
              className={`${styles.colorBtn} ${color === c ? styles.activeColor : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
        <div className={styles.separator} />
        <div className={styles.toolGroup}>
          <label className={styles.widthLabel}>
            Size:
            <input
              type="range"
              min={3}
              max={30}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className={styles.widthSlider}
            />
            <span className={styles.widthValue}>{strokeWidth}</span>
          </label>
        </div>
        {tool === 'step' && (
          <>
            <div className={styles.separator} />
            <div className={styles.toolGroup}>
              <span className={styles.widthLabel}>
                Next: <span className={styles.widthValue}>{stepCounter}</span>
              </span>
              <button
                className={styles.toolBtn}
                onClick={() => setStepCounter(1)}
                title="Reset step counter to 1"
              >
                Reset #
              </button>
            </div>
          </>
        )}
      </div>

      {/* Canvas area */}
      <div className={styles.canvasContainer} ref={containerRef}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          style={canvasStyle}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />

        {/* Text input overlay */}
        {showTextInput && (
          <div className={styles.textInputOverlay}>
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleTextSubmit()}
              className={styles.textInputField}
              placeholder="Type text and press Enter"
              autoFocus
            />
            <button className={styles.textSubmitBtn} onClick={handleTextSubmit}>
              OK
            </button>
            <button className={styles.textCancelBtn} onClick={() => setShowTextInput(false)}>
              Cancel
            </button>
          </div>
        )}

        {/* Zoom controls */}
        <div className={styles.zoomControls}>
          <button className={styles.zoomBtn} onClick={handleZoomOut} title="Zoom Out">
            &minus;
          </button>
          <span className={styles.zoomLevel}>{Math.round(zoom * 100)}%</span>
          <button className={styles.zoomBtn} onClick={handleZoomIn} title="Zoom In">
            +
          </button>
          <button className={styles.zoomBtn} onClick={handleZoomFit} title="Fit to Screen">
            Fit
          </button>
          <button className={styles.zoomBtn} onClick={handleZoom100} title="Actual Size">
            1:1
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className={styles.footer}>
        <button className={styles.saveBtn} onClick={handleSave}>
          Save
        </button>
        <button className={styles.copyBtn} onClick={handleCopyClipboard}>
          Copy to Clipboard
        </button>
        <button className={styles.discardBtn} onClick={onBack}>
          Discard
        </button>
      </div>
    </div>
  );
}

export default AnnotationEditor;
