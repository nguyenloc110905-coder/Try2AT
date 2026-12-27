'use client';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TourStep } from '../lib/lab-tour';
import css from './SpotlightTour.module.css';

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const PAD = 6;
const GAP = 12;
const EDGE = 12;
/** How long a control may take to appear before its step is passed over. */
const WAIT_MS = 1200;

function findAll(step: TourStep): Element[] {
  return [...document.querySelectorAll(step.selector ?? `[data-tour="${step.id}"]`)].filter(
    (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    },
  );
}

function boxOf(els: Element[]): Box | null {
  if (!els.length) return null;
  const rects = els.map((el) => el.getBoundingClientRect());
  return {
    left: Math.max(0, Math.min(...rects.map((r) => r.left)) - PAD),
    top: Math.max(0, Math.min(...rects.map((r) => r.top)) - PAD),
    right: Math.min(window.innerWidth, Math.max(...rects.map((r) => r.right)) + PAD),
    bottom: Math.min(window.innerHeight, Math.max(...rects.map((r) => r.bottom)) + PAD),
  };
}

/** Beside the lit control where there is room, otherwise over the free part of the screen. */
function placeCard(box: Box, w: number, h: number): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clamp = (v: number, max: number) => Math.max(EDGE, Math.min(v, max - EDGE));
  const left = clamp((box.left + box.right) / 2 - w / 2, vw - w);
  if (box.bottom + GAP + h + EDGE <= vh) return { left, top: box.bottom + GAP };
  if (box.top - GAP - h >= EDGE) return { left, top: box.top - GAP - h };
  const top = clamp((box.top + box.bottom) / 2 - h / 2, vh - h);
  if (box.right + GAP + w + EDGE <= vw) return { left: box.right + GAP, top };
  if (box.left - GAP - w >= EDGE) return { left: box.left - GAP - w, top };
  return { left, top: vh - h - EDGE };
}

export interface SpotlightTourProps {
  steps: readonly TourStep[];
  /** Puts the control of a step on screen, for example by opening its tab. */
  onStep?: (step: TourStep) => void;
  onClose: () => void;
}

/** Dims the page, lights up one control at a time and says what it does. Mount it to start. */
export default function SpotlightTour({ steps: all, onStep, onClose }: SpotlightTourProps) {
  // Controls this page does not have are left out; those behind a tab are looked for on the way.
  const [steps] = useState(() => all.filter((s) => s.pane || findAll(s).length > 0));
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState({ left: EDGE, top: EDGE });
  const [covered, setCovered] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const direction = useRef(1);
  const titleId = useId();
  const textId = useId();
  const step = steps[index];
  const nextPart = steps.findIndex((s, i) => i > index && s.part !== step?.part);

  const handlers = useRef({ onStep, onClose });
  useEffect(() => {
    handlers.current = { onStep, onClose };
  });

  const go = useCallback(
    (to: number) => {
      if (to >= steps.length) return handlers.current.onClose();
      direction.current = to < index ? -1 : 1;
      setIndex(Math.max(0, to));
    },
    [index, steps.length],
  );

  useEffect(() => {
    if (!step) handlers.current.onClose();
  }, [step]);

  // Focus goes back to where it was when the guide ends.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (!step) return;
    handlers.current.onStep?.(step);
    let frame = 0;
    let scrolled = false;
    let missingSince = performance.now();
    const follow = () => {
      const dialog = document.querySelector('[aria-modal="true"]:not([data-spotlight])');
      setCovered(Boolean(dialog));
      const els = findAll(step);
      if (els.length && !scrolled) {
        scrolled = true;
        // A tall one goes to the top, which leaves room for the card below it.
        const tall = els[0]!.getBoundingClientRect().height > window.innerHeight * 0.4;
        els[0]!.scrollIntoView({
          block: tall ? 'start' : 'center',
          inline: 'nearest',
          behavior: 'instant',
        });
      }
      const found = boxOf(els);
      if (found || dialog) missingSince = performance.now();
      else if (performance.now() - missingSince > WAIT_MS) {
        if (index === 0) direction.current = 1;
        return go(index + direction.current);
      }
      if (found) {
        setBox((prev) =>
          prev && (Object.keys(found) as (keyof Box)[]).every((k) => prev[k] === found[k])
            ? prev
            : found,
        );
        const w = cardRef.current?.offsetWidth ?? 340;
        const h = cardRef.current?.offsetHeight ?? 200;
        const at = placeCard(found, w, h);
        setCard((prev) => (prev.left === at.left && prev.top === at.top ? prev : at));
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [go, index, step]);

  useEffect(() => {
    if (!covered) nextRef.current?.focus({ preventScroll: true });
  }, [index, covered]);

  useEffect(() => {
    if (covered) return;
    const onKey = (e: KeyboardEvent) => {
      // Page shortcuts must not act on what is behind the guide.
      e.stopPropagation();
      if (e.key === 'Escape') handlers.current.onClose();
      else if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'Tab') {
        const buttons = [...(cardRef.current?.querySelectorAll('button') ?? [])];
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const to = (at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        e.preventDefault();
        buttons[to]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [covered, go, index]);

  if (!step || covered) return null;

  const b = box ?? { left: 0, top: 0, right: 0, bottom: 0 };
  const hole = `${b.left}px ${b.top}px, ${b.right}px ${b.top}px, ${b.right}px ${b.bottom}px, ${b.left}px ${b.bottom}px, ${b.left}px ${b.top}px`;

  return createPortal(
    <div className={css.root}>
      <div
        className={css.dim}
        style={{ clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${hole})` }}
      />
      {box && (
        <div
          className={css.ring}
          style={{ left: b.left, top: b.top, width: b.right - b.left, height: b.bottom - b.top }}
        />
      )}
      <div
        ref={cardRef}
        className={css.card}
        style={{ ...card, visibility: box ? 'visible' : 'hidden' }}
        role="dialog"
        aria-modal="true"
        data-spotlight=""
        aria-labelledby={titleId}
        aria-describedby={textId}
      >
        <div className={css.head}>
          <span>{step.part}</span>
          <span>
            {index + 1} of {steps.length}
          </span>
        </div>
        <div aria-live="polite">
          <h2 id={titleId} className={css.title}>
            {step.title}
          </h2>
          <p id={textId} className={css.text}>
            {step.text}
          </p>
        </div>
        <div className={css.actions}>
          <button type="button" className={css.quiet} onClick={onClose}>
            Skip all
          </button>
          {nextPart > index + 1 && (
            <button type="button" className={css.quiet} onClick={() => go(nextPart)}>
              Skip part
            </button>
          )}
          <span className={css.push} />
          {index > 0 && (
            <button type="button" className={css.back} onClick={() => go(index - 1)}>
              Back
            </button>
          )}
          <button ref={nextRef} type="button" className={css.next} onClick={() => go(index + 1)}>
            {index === steps.length - 1 ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
