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

function AnnotationEditor({ imagePath, onBack }: AnnotationEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<AnnotationTool>('arrow');
  const [color, setColor] = useState('#e74c3c');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [actions, setActions] = useState<DrawAction[]>([]);
  const [currentPoints, setCurrentPoints] = useState<{ x: number; y: number }[]>([]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [textInput, setTextInput] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const [textPos, setTextPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setImage(img);
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = img.width;
        canvas.height = img.height;
        redraw(img, []);
      }
    };
    // Load image from data URL or file path
    if (imagePath.startsWith('data:') || imagePath.startsWith('http')) {
      img.src = imagePath;
    } else {
      img.src = `file://${imagePath}`;
    }
  }, [imagePath]);

  useEffect(() => {
    if (image) {
      redraw(image, actions);
    }
  }, [actions, image]);

  function redraw(img: HTMLImageElement, drawActions: DrawAction[]) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    for (const action of drawActions) {
      drawAction(ctx, action);
    }
  }

  function drawAction(ctx: CanvasRenderingContext2D, action: DrawAction) {
    ctx.strokeStyle = action.color;
    ctx.fillStyle = action.color;
    ctx.lineWidth = action.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const pts = action.points;
    if (pts.length < 1) return;

    switch (action.tool) {
      case 'arrow': {
        if (pts.length < 2) return;
        const start = pts[0];
        const end = pts[pts.length - 1];
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        // Arrowhead
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        const headLen = 15;
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - headLen * Math.cos(angle - 0.5), end.y - headLen * Math.sin(angle - 0.5));
        ctx.lineTo(end.x - headLen * Math.cos(angle + 0.5), end.y - headLen * Math.sin(angle + 0.5));
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'rectangle': {
        if (pts.length < 2) return;
        const x = Math.min(pts[0].x, pts[1].x);
        const y = Math.min(pts[0].y, pts[1].y);
        const w = Math.abs(pts[1].x - pts[0].x);
        const h = Math.abs(pts[1].y - pts[0].y);
        ctx.strokeRect(x, y, w, h);
        break;
      }
      case 'circle': {
        if (pts.length < 2) return;
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        const rx = Math.abs(pts[1].x - pts[0].x) / 2;
        const ry = Math.abs(pts[1].y - pts[0].y) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'line': {
        if (pts.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.stroke();
        break;
      }
      case 'freehand': {
        if (pts.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
        break;
      }
      case 'highlight': {
        if (pts.length < 2) return;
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
    }
  }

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

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const pos = getCanvasPos(e);

    if (tool === 'text') {
      setTextPos(pos);
      setShowTextInput(true);
      return;
    }

    setIsDrawing(true);
    setCurrentPoints([pos]);
  }, [tool]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDrawing) return;
    const pos = getCanvasPos(e);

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

      redraw(image, actions);
      const liveAction: DrawAction = {
        tool,
        points: tool === 'freehand' ? [...currentPoints, pos] : [currentPoints[0], pos],
        color,
        strokeWidth,
      };
      drawAction(ctx, liveAction);
    }
  }, [isDrawing, tool, color, strokeWidth, actions, image, currentPoints]);

  const handleMouseUp = useCallback(() => {
    if (!isDrawing) return;
    setIsDrawing(false);

    if (currentPoints.length >= 1) {
      setActions((prev) => [...prev, {
        tool,
        points: currentPoints,
        color,
        strokeWidth,
      }]);
    }
    setCurrentPoints([]);
  }, [isDrawing, currentPoints, tool, color, strokeWidth]);

  function handleTextSubmit() {
    if (textInput.trim()) {
      setActions((prev) => [...prev, {
        tool: 'text',
        points: [textPos],
        color,
        strokeWidth,
        text: textInput,
      }]);
    }
    setShowTextInput(false);
    setTextInput('');
  }

  function handleUndo() {
    setActions((prev) => prev.slice(0, -1));
  }

  async function handleSave() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    await window.electronAPI.saveAnnotated(imagePath, dataUrl);
    onBack();
  }

  async function handleCopyClipboard() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (blob) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
      } catch {
        // Fallback - save via electron
      }
    }
  }

  const tools: { id: AnnotationTool; label: string }[] = [
    { id: 'arrow', label: 'Arrow' },
    { id: 'rectangle', label: 'Rect' },
    { id: 'circle', label: 'Circle' },
    { id: 'line', label: 'Line' },
    { id: 'text', label: 'Text' },
    { id: 'highlight', label: 'Highlight' },
    { id: 'freehand', label: 'Draw' },
  ];

  const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#ffffff', '#000000'];

  return (
    <div className={styles.editor}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={onBack}>&larr; Back</button>
        <h2 className={styles.title}>Edit</h2>
        <div className={styles.headerActions}>
          <button className={styles.undoBtn} onClick={handleUndo} disabled={actions.length === 0}>
            Undo
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.toolGroup}>
          {tools.map((t) => (
            <button
              key={t.id}
              className={`${styles.toolBtn} ${tool === t.id ? styles.activeTool : ''}`}
              onClick={() => setTool(t.id)}
              title={t.label}
            >
              {t.label}
            </button>
          ))}
        </div>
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
        <div className={styles.toolGroup}>
          <label className={styles.widthLabel}>
            Size:
            <input
              type="range"
              min={1}
              max={10}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className={styles.widthSlider}
            />
          </label>
        </div>
      </div>

      <div className={styles.canvasContainer}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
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
            <button className={styles.textSubmitBtn} onClick={handleTextSubmit}>OK</button>
            <button className={styles.textCancelBtn} onClick={() => setShowTextInput(false)}>Cancel</button>
          </div>
        )}
      </div>

      <div className={styles.footer}>
        <button className={styles.saveBtn} onClick={handleSave}>Save</button>
        <button className={styles.copyBtn} onClick={handleCopyClipboard}>Copy to Clipboard</button>
        <button className={styles.discardBtn} onClick={onBack}>Discard</button>
      </div>
    </div>
  );
}

export default AnnotationEditor;
