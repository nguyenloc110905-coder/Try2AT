'use client';
import { createContext, useCallback, useContext, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/* ---------- Skeleton ---------- */
export function Skeleton({ h = 16, w = '100%', r = 8, style }: { h?: number | string; w?: number | string; r?: number; style?: CSSProperties }) {
  return <span className="skel" aria-hidden style={{ height: h, width: w, borderRadius: r, ...style }} />;
}
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Đang tải" className="skel-page">
      <Skeleton h={14} w={120} /> <Skeleton h={36} w="40%" r={10} />
      <div className="skel-row">{[0, 1, 2].map((i) => <Skeleton key={i} h={64} w={150} r={10} />)}</div>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={96} r={14} />)}
      <span className="sr-only">Đang tải…</span>
    </div>
  );
}

/* ---------- Trạng thái rỗng ---------- */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8 12h8" strokeLinecap="round" /></svg>
      <strong>{title}</strong>
      {children && <p className="muted small">{children}</p>}
      {action}
    </div>
  );
}

/* ---------- Toast ---------- */
type Kind = 'ok' | 'err' | 'info';
interface T { id: number; kind: Kind; text: string }
const Ctx = createContext<(text: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, kind: Kind = 'info') => {
    const id = ++n.current;
    setItems((x) => [...x.slice(-3), { id, kind, text }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), kind === 'err' ? 6000 : 3500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts" role="region" aria-label="Thông báo" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
      </div>
    </Ctx.Provider>
  );
}

/* ---------- Nút sao chép ---------- */
export function CopyButton({ text, label = 'Sao chép' }: { text: string; label?: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); toast('Đã sao chép', 'ok'); }
    catch { toast('Không sao chép được. Hãy chọn và sao chép thủ công.', 'err'); }
  }
  return <button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{done ? 'Đã chép ✓' : label}</button>;
}
