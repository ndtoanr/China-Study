"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, Eye, EyeOff, Grid, Volume2 } from "lucide-react";
import { speakChinese } from "@/lib/speech";

interface WritingCanvasProps {
  characters: string[];
  speechRate?: number;
  onPracticeDone?: () => void;
}

export function WritingCanvas({
  characters,
  speechRate = 0.85,
  onPracticeDone,
}: WritingCanvasProps) {
  const uniqueChars = Array.from(
    new Set(
      characters
        .join("")
        .split("")
        .filter((ch) => /[\u4e00-\u9fff]/.test(ch))
    )
  );

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showGuide, setShowGuide] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [strokeCount, setStrokeCount] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const currentChar = uniqueChars[selectedIdx] || "汉";

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setStrokeCount(0);
  };

  useEffect(() => {
    clearCanvas();
  }, [currentChar]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getCoords(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pt = getCoords(e);
    ctx.strokeStyle = "#1c1917";
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ) {
      ctx.strokeStyle = "#f5f0e8";
    }
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (drawingRef.current) {
      drawingRef.current = false;
      lastPointRef.current = null;
      setStrokeCount((c) => {
        const next = c + 1;
        if (next === 3) onPracticeDone?.();
        return next;
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Character Picker */}
      {uniqueChars.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {uniqueChars.map((ch, idx) => (
            <button
              key={`${ch}-${idx}`}
              type="button"
              onClick={() => {
                setSelectedIdx(idx);
                speakChinese(ch, speechRate);
              }}
              className={`shrink-0 w-12 h-12 rounded-xl font-hanzi text-2xl border transition-all ${
                idx === selectedIdx
                  ? "bg-[var(--accent)] text-white border-[var(--accent)] shadow-sm"
                  : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)]/50"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {/* Rice Grid (米字格) Canvas */}
      <div className="relative mx-auto w-full max-w-[320px] aspect-square rounded-2xl border-2 border-[var(--accent)]/50 bg-[var(--surface)] overflow-hidden shadow-sm">
        {/* Mi-zi-ge SVG Guide */}
        {showGrid && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
          >
            <line x1="50" y1="0" x2="50" y2="100" stroke="#C83E2B" strokeWidth="0.6" strokeDasharray="2 2" />
            <line x1="0" y1="50" x2="100" y2="50" stroke="#C83E2B" strokeWidth="0.6" strokeDasharray="2 2" />
            <line x1="0" y1="0" x2="100" y2="100" stroke="#C83E2B" strokeWidth="0.45" strokeDasharray="2 3" />
            <line x1="100" y1="0" x2="0" y2="100" stroke="#C83E2B" strokeWidth="0.45" strokeDasharray="2 3" />
          </svg>
        )}

        {/* Faded Character Template */}
        {showGuide && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
            <span className="font-hanzi text-[210px] leading-none text-[var(--ink)] opacity-[0.14]">
              {currentChar}
            </span>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={640}
          height={640}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative z-10 w-full h-full touch-none cursor-crosshair"
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => speakChinese(currentChar, speechRate)}
          className="px-3.5 py-2 rounded-xl text-sm font-medium bg-[var(--accent-soft)] text-[var(--accent)] flex items-center gap-1.5"
        >
          <Volume2 className="w-4 h-4" /> Nghe “{currentChar}”
        </button>
        <button
          type="button"
          onClick={() => setShowGuide((g) => !g)}
          className="px-3.5 py-2 rounded-xl text-sm font-medium bg-[var(--surface)] border border-[var(--border)] flex items-center gap-1.5"
        >
          {showGuide ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          {showGuide ? "Ẩn mẫu" : "Hiện mẫu"}
        </button>
        <button
          type="button"
          onClick={() => setShowGrid((g) => !g)}
          className="px-3.5 py-2 rounded-xl text-sm font-medium bg-[var(--surface)] border border-[var(--border)] flex items-center gap-1.5"
        >
          <Grid className="w-4 h-4" /> Ô chữ
        </button>
        <button
          type="button"
          onClick={clearCanvas}
          className="px-3.5 py-2 rounded-xl text-sm font-medium bg-[var(--surface)] border border-[var(--border)] flex items-center gap-1.5"
        >
          <Eraser className="w-4 h-4" /> Xóa ({strokeCount})
        </button>
      </div>
    </div>
  );
}
