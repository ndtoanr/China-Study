"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Headphones,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { getMediaBlob } from "@/lib/audio-db";

export interface AudioTrackOption {
  id: string;
  name: string;
  url: string;
}

interface AudioPlayerProps {
  title: string;
  subtitle?: string;
  audioKey?: string;
  audioUrl?: string;
  tracks?: AudioTrackOption[];
  allLevelTracks?: AudioTrackOption[];
  onPlayed?: () => void;
}

const SPEEDS = [0.75, 1, 1.25];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function AudioPlayer({
  title,
  subtitle,
  audioKey,
  audioUrl,
  tracks = [],
  allLevelTracks = [],
  onPlayed,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [loopAB, setLoopAB] = useState<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  });
  const [loading, setLoading] = useState(false);

  const effectiveUrl = selectedUrl || tracks[0]?.url || audioUrl || null;
  const activeTrackIdx = tracks.findIndex((t) => t.url === effectiveUrl);
  const activeTrackName =
    tracks.find((t) => t.url === effectiveUrl)?.name ||
    allLevelTracks.find((t) => t.url === effectiveUrl)?.name ||
    subtitle;

  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;

    async function resolveSource() {
      if (!selectedUrl && audioKey) {
        setLoading(true);
        try {
          const blob = await getMediaBlob(audioKey);
          if (!cancelled && blob) {
            revokedUrl = URL.createObjectURL(blob);
            setSrc(revokedUrl);
            setLoading(false);
            return;
          }
        } catch {
          // fallback to URL
        }
        setLoading(false);
      }
      if (!cancelled) {
        setSrc(effectiveUrl);
        setCurrent(0);
        setPlaying(false);
      }
    }

    void resolveSource();
    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [audioKey, effectiveUrl, selectedUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[speedIdx];
    }
  }, [speedIdx]);

  const switchTrack = (url: string, autoPlay = true) => {
    setSelectedUrl(url);
    setLoopAB({ a: null, b: null });
    if (autoPlay) {
      window.setTimeout(() => {
        audioRef.current?.play().catch(() => undefined);
      }, 150);
    }
  };

  if (!src && !loading && allLevelTracks.length === 0) {
    return (
      <div className="paper-card p-3.5 flex items-center gap-3 text-sm text-[var(--ink-muted)] bg-[var(--surface-muted)]/60">
        <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
          <Headphones className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="font-medium text-[var(--ink)] truncate">{title}</div>
          <div className="text-xs">
            Chưa có file nghe cho bài này — vào mục <strong>Tủ sách</strong> giải nén file ZIP MP3 là app tự gắn!
          </div>
        </div>
      </div>
    );
  }

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !src) return;
    if (playing) {
      el.pause();
    } else {
      try {
        await el.play();
        onPlayed?.();
      } catch {
        // ignore iOS block
      }
    }
  };

  const skip = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.min(duration || 0, Math.max(0, el.currentTime + delta));
  };

  const cycleAB = () => {
    const el = audioRef.current;
    if (!el) return;
    if (loopAB.a === null) {
      setLoopAB({ a: el.currentTime, b: null });
    } else if (loopAB.b === null) {
      const b = Math.max(loopAB.a + 1, el.currentTime);
      setLoopAB({ a: loopAB.a, b });
      el.currentTime = loopAB.a;
    } else {
      setLoopAB({ a: null, b: null });
    }
  };

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el) return;
    if (loopAB.a !== null && loopAB.b !== null && el.currentTime >= loopAB.b) {
      el.currentTime = loopAB.a;
    }
    setCurrent(el.currentTime);
  };

  const handlePrevTrack = () => {
    if (tracks.length <= 1) return;
    const prevIdx = activeTrackIdx > 0 ? activeTrackIdx - 1 : tracks.length - 1;
    switchTrack(tracks[prevIdx].url, true);
  };

  const handleNextTrack = () => {
    if (tracks.length <= 1) return;
    const nextIdx = activeTrackIdx >= 0 && activeTrackIdx < tracks.length - 1 ? activeTrackIdx + 1 : 0;
    switchTrack(tracks[nextIdx].url, true);
  };

  return (
    <div className="paper-card p-3.5 shadow-sm space-y-2.5">
      {src && (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onTimeUpdate={handleTimeUpdate}
        />
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          disabled={!src}
          aria-label={playing ? "Tạm dừng" : "Phát"}
          className="w-11 h-11 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-50"
        >
          {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{title}</div>
              {activeTrackName && (
                <div className="text-[11px] text-[var(--ink-muted)] truncate">
                  Đang chọn: <strong className="text-[var(--ink)]">{activeTrackName}</strong>
                </div>
              )}
            </div>
            <div className="text-[11px] tabular-nums text-[var(--ink-muted)] shrink-0">
              {fmtTime(current)} / {fmtTime(duration)}
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={current}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (audioRef.current) audioRef.current.currentTime = t;
              setCurrent(t);
            }}
            className="w-full h-1.5 accent-[var(--accent)] cursor-pointer"
          />
        </div>
      </div>

      {/* Track Switcher Pills (khi bài có nhiều file MP3: 01-1, 01-2, 01-3...) */}
      {tracks.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          {tracks.map((t) => {
            const active = t.url === effectiveUrl;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => switchTrack(t.url, true)}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                    : "bg-[var(--surface-muted)] text-[var(--ink-muted)] border-transparent hover:text-[var(--ink)]"
                }`}
              >
                {t.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Controls + Fallback Picker */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
        <div className="flex items-center gap-1">
          {tracks.length > 1 && (
            <button
              type="button"
              onClick={handlePrevTrack}
              title="Bài nghe trước"
              className="p-1.5 rounded-lg bg-[var(--surface-muted)] hover:opacity-85"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => skip(-5)}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--surface-muted)] hover:opacity-85 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> -5s
          </button>
          <button
            type="button"
            onClick={() => skip(5)}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--surface-muted)] hover:opacity-85 flex items-center gap-1"
          >
            +5s <RotateCw className="w-3.5 h-3.5" />
          </button>
          {tracks.length > 1 && (
            <button
              type="button"
              onClick={handleNextTrack}
              title="Bài nghe tiếp"
              className="p-1.5 rounded-lg bg-[var(--surface-muted)] hover:opacity-85"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {allLevelTracks.length > 0 && (
            <select
              aria-label="Chọn file MP3 khác"
              value={effectiveUrl || ""}
              onChange={(e) => {
                if (e.target.value) switchTrack(e.target.value, true);
              }}
              className="max-w-[145px] px-2 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface-muted)] border border-[var(--border)] truncate"
            >
              <option value="">Đổi file khác...</option>
              {allLevelTracks.map((t) => (
                <option key={t.id} value={t.url}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={cycleAB}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors ${
              loopAB.a !== null
                ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                : "bg-[var(--surface-muted)] text-[var(--ink-muted)]"
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            {loopAB.a === null
              ? "Lặp A–B"
              : loopAB.b === null
              ? `Đặt B (${fmtTime(loopAB.a)})`
              : `${fmtTime(loopAB.a)}–${fmtTime(loopAB.b)}`}
          </button>
          <button
            type="button"
            onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] tabular-nums min-w-[44px]"
          >
            {SPEEDS[speedIdx]}x
          </button>
        </div>
      </div>
    </div>
  );
}
