"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, resolveMediaUrl } from "./api";
import { DEFAULT_APP_STATE } from "./sample-data";
import { getTodayKey } from "./srs";
import type {
  AppSettings,
  AppStateData,
  HskLevel,
  Lesson,
  LessonProgress,
  LibraryDocument,
  SrsRating,
  VocabItem,
} from "./types";

interface HanLoContextValue {
  state: AppStateData;
  hydrated: boolean;
  backendOnline: boolean;
  backendError: string | null;
  streak: number;
  geminiConfigured: boolean;
  refreshAll: () => Promise<void>;
  setActiveLevel: (level: HskLevel) => void;
  upsertLesson: (lesson: Partial<Lesson> & { level: HskLevel; lessonNumber: number }) => Promise<void>;
  deleteLesson: (id: string) => Promise<void>;
  toggleLessonProgress: (id: string, key: keyof LessonProgress, value?: boolean) => Promise<void>;
  recordQuizScore: (lessonId: string, score: number) => Promise<void>;
  rateVocab: (vocabId: string, rating: SrsRating) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  updateDocument: (id: string, patch: Partial<LibraryDocument>) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  // Kept for compatibility
  cloudEnabled: boolean;
}

const LOCAL_GEMINI_KEY = "hanlo-gemini-key";
const HanLoContext = createContext<HanLoContextValue | null>(null);

function normalizeLesson(l: Lesson): Lesson {
  return {
    ...l,
    textbookAudioUrl: resolveMediaUrl(l.textbookAudioUrl),
    workbookAudioUrl: resolveMediaUrl(l.workbookAudioUrl),
    writingPdfUrl: resolveMediaUrl(l.writingPdfUrl),
  };
}

export function HanLoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppStateData>(DEFAULT_APP_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [health, lessonsRes, vocabRes, docsRes, statsRes, settingsRes] =
        await Promise.all([
          apiFetch<{ geminiConfigured: boolean }>("/api/health"),
          apiFetch<{ data: Lesson[] }>("/api/lessons"),
          apiFetch<{ data: VocabItem[] }>("/api/vocab"),
          apiFetch<{ data: LibraryDocument[] }>("/api/documents"),
          apiFetch<{
            streak: number;
            today: { cardsReviewed: number; lessonsCompleted: number; minutesSpent: number };
          }>("/api/stats"),
          apiFetch<{ data: Partial<AppSettings> }>("/api/admin/settings"),
        ]);

      const localGemini =
        typeof window !== "undefined" ? localStorage.getItem(LOCAL_GEMINI_KEY) || "" : "";

      setGeminiConfigured(Boolean(health.geminiConfigured || localGemini));
      setStreak(statsRes.streak || 0);
      setBackendOnline(true);
      setBackendError(null);

      setState({
        lessons: (lessonsRes.data || []).map(normalizeLesson),
        vocab: vocabRes.data || [],
        documents: docsRes.data || [],
        studyLogs: [
          {
            date: getTodayKey(),
            cardsReviewed: statsRes.today?.cardsReviewed || 0,
            lessonsCompleted: statsRes.today?.lessonsCompleted || 0,
            minutesSpent: statsRes.today?.minutesSpent || 0,
          },
        ],
        settings: {
          ...DEFAULT_APP_STATE.settings,
          ...(settingsRes.data || {}),
          geminiApiKey: localGemini || undefined,
        },
      });
    } catch (err) {
      setBackendOnline(false);
      setBackendError(
        err instanceof Error
          ? err.message
          : "Không kết nối được backend (hãy chạy npm run dev:backend)."
      );
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void refreshAll();
    });
  }, [refreshAll]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    if (patch.geminiApiKey !== undefined && typeof window !== "undefined") {
      if (patch.geminiApiKey.trim()) {
        localStorage.setItem(LOCAL_GEMINI_KEY, patch.geminiApiKey.trim());
        setGeminiConfigured(true);
      } else {
        localStorage.removeItem(LOCAL_GEMINI_KEY);
      }
    }
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    const serverPatch = { ...patch };
    delete serverPatch.geminiApiKey; // Keep browser override key local only
    if (Object.keys(serverPatch).length > 0) {
      await apiFetch("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify(serverPatch),
      }).catch(() => undefined);
    }
  }, []);

  const setActiveLevel = useCallback(
    (level: HskLevel) => {
      void updateSettings({ activeLevel: level });
    },
    [updateSettings]
  );

  const upsertLesson = useCallback(
    async (lesson: Partial<Lesson> & { level: HskLevel; lessonNumber: number }) => {
      await apiFetch("/api/lessons", {
        method: "POST",
        body: JSON.stringify(lesson),
      });
      await refreshAll();
    },
    [refreshAll]
  );

  const deleteLesson = useCallback(
    async (id: string) => {
      await apiFetch(`/api/lessons/${encodeURIComponent(id)}`, { method: "DELETE" });
      await refreshAll();
    },
    [refreshAll]
  );

  const toggleLessonProgress = useCallback(
    async (id: string, key: keyof LessonProgress, value?: boolean) => {
      const res = await apiFetch<{ data: Lesson }>(`/api/lessons/${encodeURIComponent(id)}/progress`, {
        method: "POST",
        body: JSON.stringify({ key, value }),
      });
      setState((prev) => ({
        ...prev,
        lessons: prev.lessons.map((l) => (l.id === id ? normalizeLesson(res.data) : l)),
      }));
    },
    []
  );

  const recordQuizScore = useCallback(async (lessonId: string, score: number) => {
    const res = await apiFetch<{ data: Lesson }>(
      `/api/lessons/${encodeURIComponent(lessonId)}/quiz-score`,
      {
        method: "POST",
        body: JSON.stringify({ score }),
      }
    );
    setState((prev) => ({
      ...prev,
      lessons: prev.lessons.map((l) => (l.id === lessonId ? normalizeLesson(res.data) : l)),
    }));
  }, []);

  const rateVocab = useCallback(async (vocabId: string, rating: SrsRating) => {
    const res = await apiFetch<{ data: VocabItem }>(
      `/api/vocab/${encodeURIComponent(vocabId)}/review`,
      {
        method: "POST",
        body: JSON.stringify({ rating }),
      }
    );
    setState((prev) => ({
      ...prev,
      vocab: prev.vocab.map((v) => (v.id === vocabId ? res.data : v)),
    }));
  }, []);

  const updateDocument = useCallback(
    async (id: string, patch: Partial<LibraryDocument>) => {
      await apiFetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await refreshAll();
    },
    [refreshAll]
  );

  const deleteDocument = useCallback(
    async (id: string) => {
      await apiFetch(`/api/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
      await refreshAll();
    },
    [refreshAll]
  );

  return (
    <HanLoContext.Provider
      value={{
        state,
        hydrated,
        backendOnline,
        backendError,
        streak,
        geminiConfigured,
        refreshAll,
        setActiveLevel,
        upsertLesson,
        deleteLesson,
        toggleLessonProgress,
        recordQuizScore,
        rateVocab,
        deleteDocument,
        updateDocument,
        updateSettings,
        cloudEnabled: backendOnline,
      }}
    >
      {children}
    </HanLoContext.Provider>
  );
}

export function useHanLo() {
  const ctx = useContext(HanLoContext);
  if (!ctx) throw new Error("useHanLo phải được dùng bên trong HanLoProvider");
  return ctx;
}
