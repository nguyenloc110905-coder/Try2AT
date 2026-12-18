'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fetchLabNotes } from '@/lib/api';
import type { LabNoteItem } from '@/lib/types';
import type { InspectorLayout, LayoutMode, LeftTab, MobilePane } from './types';

export function useWorkspaceLayout(labId: string, labLoaded: boolean, solved: boolean) {
  const [examContext, setExamContext] = useState<{
    attemptId: string | null;
    stageIndex: number | null;
  }>({ attemptId: null, stageIndex: null });
  const [isMobile, setIsMobile] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('target');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [splitPercent, setSplitPercent] = useState(50);
  const [bottomSplitPercent, setBottomSplitPercent] = useState(48);
  const [isDragging, setIsDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<LeftTab>('history');
  const [inspectorLayout, setInspectorLayout] = useState<InspectorLayout>('request');

  // Decoder & scratchpad state
  const [decoderInput, setDecoderInput] = useState('');
  const [decoderOutput, setDecoderOutput] = useState('');
  const [decoderError, setDecoderError] = useState<string | null>(null);
  const [jwtInput, setJwtInput] = useState('');
  const draftKey = `try2at:note:${labId}`;
  const [scratchpad, setScratchpad] = useState('');
  const [savedNotes, setSavedNotes] = useState<LabNoteItem[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const attemptId = params.get('examAttempt')?.trim() || null;
    const rawStage = params.get('stage')?.trim() ?? '';
    const stageIndex = /^\d+$/.test(rawStage) ? Number.parseInt(rawStage, 10) : null;
    setExamContext({ attemptId, stageIndex });

    const mq = window.matchMedia('(max-width: 1099px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') setScratchpad(localStorage.getItem(draftKey) ?? '');
  }, [draftKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (scratchpad) localStorage.setItem(draftKey, scratchpad);
    else localStorage.removeItem(draftKey);
  }, [draftKey, scratchpad]);

  const loadNotes = useCallback(() => {
    void fetchLabNotes(labId)
      .then((res) => setSavedNotes(Array.isArray(res) ? res : (res.notes ?? [])))
      .catch(() => {});
  }, [labId]);

  useEffect(() => {
    if (labLoaded) loadNotes();
  }, [labLoaded, loadNotes]);

  useEffect(() => {
    if (!labLoaded || solved) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void api(`/labs/${labId}/heartbeat`, { method: 'POST', body: {} }).catch(() => {});
      }
    }, 60_000);
    return () => clearInterval(t);
  }, [labId, labLoaded, solved]);

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      const rect = splitRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (layoutMode === 'bottom') {
        if (rect.height <= 0) return;
        const pct = ((e.clientY - rect.top) / rect.height) * 100;
        setBottomSplitPercent(Math.max(25, Math.min(75, Math.round(pct * 10) / 10)));
      } else {
        if (rect.width <= 0) return;
        const pct = ((e.clientX - rect.left) / rect.width) * 100;
        setSplitPercent(Math.max(25, Math.min(75, Math.round(pct * 10) / 10)));
      }
    };
    const onUp = () => setIsDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDragging, layoutMode]);

  const applyLayoutPreset = useCallback((mode: LayoutMode) => {
    setLayoutMode(mode);
    if (mode === 'bottom' || mode === 'tools') setInspectorLayout('split');
    else if (mode === 'split') setInspectorLayout((prev) => (prev === 'split' ? 'request' : prev));
  }, []);

  const sendToDecoder = useCallback((text: string) => {
    setDecoderInput(text);
    setDecoderOutput('');
    setDecoderError(null);
    if (text.trim().split('.').length === 3) setJwtInput(text.trim());
    setActiveTab('decoder');
    setMobilePane('tools');
  }, []);

  return {
    examContext,
    isMobile,
    mobilePane,
    setMobilePane,
    layoutMode,
    applyLayoutPreset,
    splitPercent,
    bottomSplitPercent,
    isDragging,
    setIsDragging,
    splitRef,
    activeTab,
    setActiveTab,
    inspectorLayout,
    setInspectorLayout,
    decoderInput,
    setDecoderInput,
    decoderOutput,
    setDecoderOutput,
    decoderError,
    setDecoderError,
    jwtInput,
    setJwtInput,
    sendToDecoder,
    scratchpad,
    setScratchpad,
    savedNotes,
    loadNotes,
  };
}
