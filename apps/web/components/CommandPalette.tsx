'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { LabSummary } from '../lib/types';

interface Item { label: string; hint: string; href: string }

/** Ctrl/⌘ + K: nhảy nhanh tới trang hoặc bài. */
export default function CommandPalette({ staff }: { staff: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [labs, setLabs] = useState<LabSummary[]>([]);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((v) => !v); }
      else if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 0); api<LabSummary[]>('/labs').then(setLabs).catch(() => {}); } }, [open]);

  const items = useMemo<Item[]>(() => {
    const pages: Item[] = [
      { label: 'Trang chủ', hint: 'Trang', href: '/home' }, { label: 'Bài thực hành', hint: 'Trang', href: '/labs' },
      { label: 'Hồ sơ của tôi', hint: 'Trang', href: '/profile' }, { label: 'Báo lỗi portal', hint: 'Trang', href: '/reports' },
      ...(staff ? [{ label: 'Giám sát', hint: 'Người đứng lớp', href: '/staff' }, { label: 'Học viên', hint: 'Người đứng lớp', href: '/staff/students' }, { label: 'Lời mời', hint: 'Người đứng lớp', href: '/staff/invites' }, { label: 'Thông báo', hint: 'Người đứng lớp', href: '/staff/announcements' }] : []),
    ];
    const all = [...pages, ...labs.map((l) => ({ label: l.title, hint: `Bài · Chương ${l.chapter}${l.locked ? ' · khoá' : ''}`, href: `/labs/${l.id}` }))];
    const n = q.trim().toLowerCase();
    return (n ? all.filter((i) => i.label.toLowerCase().includes(n)) : all).slice(0, 8);
  }, [q, labs, staff]);

  function go(i?: Item) { if (!i) return; setOpen(false); router.push(i.href); }
  if (!open) return null;
  return (
    <div className="cmd-back" onMouseDown={() => setOpen(false)}>
      <div className="cmd" role="dialog" aria-modal="true" aria-label="Tìm nhanh" onMouseDown={(e) => e.stopPropagation()}>
        <input ref={input} className="cmd-input" placeholder="Tìm trang hoặc bài…" value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); } else if (e.key === 'Enter') go(items[sel]); }}
          role="combobox" aria-expanded aria-controls="cmd-list" aria-activedescendant={`cmd-${sel}`} />
        <ul id="cmd-list" role="listbox">
          {items.length === 0 && <li className="cmd-empty">Không có kết quả</li>}
          {items.map((i, n) => <li key={i.href} id={`cmd-${n}`} role="option" aria-selected={n === sel} className={n === sel ? 'on' : ''} onMouseEnter={() => setSel(n)} onClick={() => go(i)}><span>{i.label}</span><small>{i.hint}</small></li>)}
        </ul>
        <p className="cmd-foot small muted">↑↓ chọn · Enter mở · Esc đóng</p>
      </div>
    </div>
  );
}
