import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  appendPoint,
  clearStrokes,
  startStroke,
  undoStroke,
  type Point,
  type Stroke,
} from './scratchpadState';

interface ScratchpadDrawerProps {
  open: boolean;
  questionId: string;
  onClose: () => void;
}

/**
 * Isolated finger-drawing scratchpad canvas using Pointer Events.
 * Holds its own stroke state so drawing never re-renders the Timer or question card.
 */
export const ScratchpadDrawer = memo(function ScratchpadDrawer({
  open,
  questionId,
  onClose,
}: ScratchpadDrawerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const strokesRef = useRef<Stroke[]>([]);
  const [strokeCount, setStrokeCount] = useState(0);
  const [keepOnNext, setKeepOnNext] = useState(false);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.6;

    for (const stroke of strokesRef.current) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      if (stroke.length === 1) {
        ctx.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
      } else {
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i].x, stroke[i].y);
        }
      }
      ctx.stroke();
    }
  }, []);

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    redraw();
  }, [redraw]);

  useEffect(() => {
    if (!open) return;
    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);
    return () => window.removeEventListener('resize', syncCanvasSize);
  }, [open, syncCanvasSize]);

  useEffect(() => {
    if (!keepOnNext && strokesRef.current.length > 0) {
      strokesRef.current = clearStrokes();
      setStrokeCount(0);
      redraw();
    }
  }, [questionId, keepOnNext, redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = getPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    strokesRef.current = startStroke(strokesRef.current, pt);
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const pt = getPoint(e);
    if (!pt) return;
    strokesRef.current = appendPoint(strokesRef.current, pt);
    redraw();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleUndo = () => {
    strokesRef.current = undoStroke(strokesRef.current);
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = clearStrokes();
    setStrokeCount(0);
    redraw();
  };

  if (!open) return null;

  return (
    <section
      aria-label="Bảng nháp tay"
      className="mr-surface-raised-sm mt-2.5 rounded-2xl p-2.5"
      style={{ borderColor: 'rgba(45, 212, 191, 0.32)' }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#2DD4BF]">
          Bảng nháp tay
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setKeepOnNext((v) => !v)}
            className={`mr-surface-key min-h-[30px] rounded-lg px-2 text-[11px] font-semibold ${
              keepOnNext ? 'text-[#FBBF24]' : 'text-[#CBD5E1]'
            }`}
            style={keepOnNext ? { borderColor: 'rgba(251, 191, 36, 0.45)' } : undefined}
          >
            {keepOnNext ? 'Giữ khi đổi câu' : 'Tự xóa khi đổi câu'}
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokeCount === 0}
            className="mr-surface-key min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold text-[#E2E8F0] disabled:opacity-40"
          >
            Hoàn tác
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={strokeCount === 0}
            className="mr-surface-key min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold text-[#FB7185] disabled:opacity-40"
          >
            Xóa hết
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng nháp"
            className="mr-surface-key min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold text-[#E2E8F0]"
          >
            Ẩn
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="mr-surface-well h-[150px] w-full touch-none rounded-xl"
      />
    </section>
  );
});
