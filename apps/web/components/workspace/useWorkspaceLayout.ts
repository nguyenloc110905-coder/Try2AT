'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fetchLabNotes } from '@/lib/api';
import type { LabNoteItem } from '@/lib/types';
import { useLabDraft } from '@/lib/use-lab-draft';
import { useWorkspaceSessionState } from '@/lib/use-workspace-session-state';
import type { InspectorLayout, LayoutMode, LeftTab, MobilePane } from './types';

export function useWorkspaceLayout(
  labId: string,
  userId: string | undefined,
  labLoaded: boolean,
  solved: boolean,
) {
  const [examContext, setExamContext] = useState<{
    attemptId: string | null;
    stageIndex: number | null;
  } | null>(null);
  const sessionScope =
    userId && examContext
      ? JSON.stringify([userId, labId, examContext.attemptId, examContext.stageIndex])
      : null;
  const [isMobile, setIsMobile] = useState(false);
  const [mobilePane, setMobilePane] = useWorkspaceSessionState<MobilePane>(
    sessionScope,
    'pane',
    'brief',
  );
  const [layoutMode, setLayoutMode] = useWorkspaceSessionState<LayoutMode>(
    sessionScope,
    'layout',
    'split',
  );
  const [splitPercent, setSplitPercent] = useState(50);
  const [bottomSplitPercent, setBottomSplitPercent] = useState(48);
  const [isDragging, setIsDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useWorkspaceSessionState<LeftTab>(sessionScope, 'tab', 'brief');
  const [inspectorLayout, setInspectorLayout] = useState<InspectorLayout>('request');

  // Cipher & scratchpad state
  const [decoderInput, setDecoderInput] = useState('');
  const [decoderOutput, setDecoderOutput] = useState('');
  const [decoderError, setDecoderError] = useState<string | null>(null);
  const [jwtInput, setJwtInput] = useState('');
  const [
    scratchpad,
    setScratchpad,
    scratchpadReady,
    scratchpadStorageError,
    scratchpadConflict,
    resolveScratchpadConflict,
    scratchpadResolving,
    scratchpadCoordinationError,
  ] = useLabDraft('note', userId, labId);
  const [savedNotes, setSavedNotes] = useState<LabNoteItem[]>([]);
  const [notesState, setNotesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const notesRequest = useRef(0);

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

  const loadNotes = useCallback(() => {
    const request = ++notesRequest.current;
    setNotesState('loading');
    void fetchLabNotes(labId)
      .then((res) => {
        if (request !== notesRequest.current) return;
        setSavedNotes(Array.isArray(res) ? res : (res.notes ?? []));
        setNotesState('ready');
      })
      .catch(() => {
        if (request === notesRequest.current) setNotesState('error');
      });
  }, [labId]);

  useEffect(() => {
    const counter = notesRequest;
    setSavedNotes([]);
    if (labLoaded && userId) loadNotes();
    return () => {
      counter.current++;
    };
  }, [labLoaded, userId, loadNotes]);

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

  const applyLayoutPreset = useCallback(
    (mode: LayoutMode) => {
      setLayoutMode(mode);
      if (mode === 'bottom' || mode === 'tools') setInspectorLayout('split');
      else if (mode === 'split')
        setInspectorLayout((prev) => (prev === 'split' ? 'request' : prev));
    },
    [setLayoutMode],
  );

  const sendToDecoder = useCallback(
    (text: string) => {
      setDecoderInput(text);
      setDecoderOutput('');
      setDecoderError(null);
      if (text.trim().split('.').length === 3) setJwtInput(text.trim());
      setActiveTab('decoder');
      setMobilePane('tools');
    },
    [setActiveTab, setMobilePane],
  );

  return {
    examContext: examContext ?? { attemptId: null, stageIndex: null },
    sessionScope,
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
    scratchpadReady,
    scratchpadStorageError,
    scratchpadConflict,
    resolveScratchpadConflict,
    scratchpadResolving,
    scratchpadCoordinationError,
    savedNotes,
    notesState,
    loadNotes,
  };
}
