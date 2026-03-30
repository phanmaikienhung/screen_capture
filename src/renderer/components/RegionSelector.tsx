import React, { useRef, useState, useEffect, useCallback } from 'react';
import styles from './RegionSelector.module.css';

interface Props {
  displayIndex: number;
}

function RegionSelector({ displayIndex }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const displayOffsetRef = useRef({ x: 0, y: 0 });
  const dprRef = useRef(window.devicePixelRatio || 1);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [currentPos, setCurrentPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Use devicePixelRatio for sharp rendering on high-DPI displays
    const dpr = dprRef.current;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';

    // Override body background to black
    document.body.style.background = '#000';

    // Pull this display's screenshot from main process
    window.electronAPI.getRegionDisplayData(displayIndex).then((data) => {
      if (!data) {
        setReady(true);
        return;
      }

      displayOffsetRef.current = { x: data.offsetX, y: data.offsetY };

      const img = new Image();
      img.onload = () => {
        bgImageRef.current = img;
        setReady(true);
      };
      img.src = data.dataUrl;
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.close();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [displayIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    drawOverlay(canvas);
  }, [startPos, currentPos, isDrawing, ready]);

  function drawOverlay(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bg = bgImageRef.current;
    const dpr = dprRef.current;

    // Scale context by DPR so we can draw in CSS pixel coordinates
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w0 = window.innerWidth;
    const h0 = window.innerHeight;

    ctx.clearRect(0, 0, w0, h0);

    // Draw the screenshot as background (fills entire window in CSS pixels)
    if (bg) {
      ctx.drawImage(bg, 0, 0, w0, h0);
    }

    // Dark semi-transparent overlay on top
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(0, 0, w0, h0);

    if (isDrawing) {
      const x = Math.min(startPos.x, currentPos.x);
      const y = Math.min(startPos.y, currentPos.y);
      const w = Math.abs(currentPos.x - startPos.x);
      const h = Math.abs(currentPos.y - startPos.y);

      // Clear the selected region to show the original screenshot
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      if (bg) {
        ctx.drawImage(bg, 0, 0, w0, h0);
      }
      ctx.restore();

      // Selection border - elegant gold
      ctx.strokeStyle = '#c5a55a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);

      // Corner accents
      const cornerLen = Math.min(16, w / 4, h / 4);
      ctx.strokeStyle = '#d4b76a';
      ctx.lineWidth = 3;
      // top-left
      ctx.beginPath(); ctx.moveTo(x, y + cornerLen); ctx.lineTo(x, y); ctx.lineTo(x + cornerLen, y); ctx.stroke();
      // top-right
      ctx.beginPath(); ctx.moveTo(x + w - cornerLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cornerLen); ctx.stroke();
      // bottom-left
      ctx.beginPath(); ctx.moveTo(x, y + h - cornerLen); ctx.lineTo(x, y + h); ctx.lineTo(x + cornerLen, y + h); ctx.stroke();
      // bottom-right
      ctx.beginPath(); ctx.moveTo(x + w - cornerLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cornerLen); ctx.stroke();

      // Dimension label - elegant style
      if (w > 30 && h > 20) {
        const label = `${Math.round(w)} \u00d7 ${Math.round(h)}`;
        ctx.font = '12px Inter, Segoe UI, sans-serif';
        const textWidth = ctx.measureText(label).width;
        const labelX = x + w / 2 - textWidth / 2 - 10;
        const labelY = y + h + 8;
        // Pill background
        ctx.fillStyle = 'rgba(15, 15, 19, 0.85)';
        const pillW = textWidth + 20;
        const pillH = 24;
        const pillR = 6;
        ctx.beginPath();
        ctx.roundRect(labelX, labelY, pillW, pillH, pillR);
        ctx.fill();
        ctx.strokeStyle = 'rgba(197, 165, 90, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Text
        ctx.fillStyle = '#c5a55a';
        ctx.textAlign = 'center';
        ctx.fillText(label, x + w / 2, labelY + 16);
      }
    } else {
      // Instructions - elegant style
      ctx.font = '14px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      const instrText = 'Click and drag to select region. Press ESC to cancel.';
      const instrW = ctx.measureText(instrText).width;
      // Background pill
      ctx.fillStyle = 'rgba(15, 15, 19, 0.8)';
      ctx.beginPath();
      ctx.roundRect(w0 / 2 - instrW / 2 - 16, 20, instrW + 32, 32, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(197, 165, 90, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e8e4df';
      ctx.fillText(instrText, w0 / 2, 41);
    }
  }

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setIsDrawing(true);
    setStartPos({ x: e.clientX, y: e.clientY });
    setCurrentPos({ x: e.clientX, y: e.clientY });
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isDrawing) {
      setCurrentPos({ x: e.clientX, y: e.clientY });
    }
  }, [isDrawing]);

  const handleMouseUp = useCallback(async () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const x = Math.min(startPos.x, currentPos.x);
    const y = Math.min(startPos.y, currentPos.y);
    const w = Math.abs(currentPos.x - startPos.x);
    const h = Math.abs(currentPos.y - startPos.y);

    if (w > 5 && h > 5) {
      // Add this display's offset to convert local coords to virtual screen coords
      const offset = displayOffsetRef.current;
      await window.electronAPI.captureRegion({
        x: x + offset.x,
        y: y + offset.y,
        width: w,
        height: h,
      });
    }
    window.close();
  }, [isDrawing, startPos, currentPos]);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    />
  );
}

export default RegionSelector;
