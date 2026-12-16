'use client';
import Link from 'next/link';
import { PageSkeleton } from '../../../components/ui';
import { fmtDate } from '../../../lib';
import type { Profile } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

const level = (n: number) => (n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4);
const BADGE_ICON: Record<string, string> = { first: '🚩', clean: '🎯', grit: '💪', notes: '📝', streak3: '🔥', streak7: '⚡', chapter: '🏅' };

export default function ProfilePage() {
  const { data: p, error, loading, reload } = useApi<Profile>('/profile');
  if (loading) return <PageSkeleton />;
  if (error || !p) return <div className="notice err" role="alert">{error?.message} <button className="link" onClick={reload}>Thử lại</button></div>;
  const earned = p.badges.filter((b) => b.earned).length;
  const weeks = Array.from({ length: 12 }, (_, w) => p.activity.slice(w * 7, w * 7 + 7));
  const total = p.activity.reduce((n, d) => n + d.n, 0);

  return (
    <>
      <header className="profile-head">
        <span className="avatar" aria-hidden>{p.user.name.trim().charAt(0).toUpperCase()}</span>
        <div>
          <h1 className="h-page">{p.user.name}</h1>
          <p className="muted">{p.user.role === 'staff' ? 'Người đứng lớp' : 'Học viên'}</p>
        </div>
      </header>

      <dl className="stats home-stats">
        <div><dt>Đã giải</dt><dd>{p.stats.solved}<span className="of">/{p.stats.total}</span></dd></div>
        <div><dt>Chuỗi hiện tại</dt><dd>{p.streak.current}<span className="of"> ngày</span></dd></div>
        <div><dt>Chuỗi dài nhất</dt><dd>{p.streak.longest}<span className="of"> ngày</span></dd></div>
        <div><dt>Huy hiệu</dt><dd>{earned}<span className="of">/{p.badges.length}</span></dd></div>
      </dl>

      <section className="panel" aria-labelledby="hd">
        <h2 id="hd" className="h-panel">Hoạt động 12 tuần qua <span className="muted small">({total} sự kiện)</span></h2>
        <div className="heat" role="img" aria-label={`${total} hoạt động trong 12 tuần qua`}>
          {weeks.map((w, i) => <div key={i} className="heat-col">{w.map((d) => <span key={d.date} className={`heat-cell l${level(d.n)}`} title={`${fmtDate(Date.parse(d.date))}: ${d.n} hoạt động`} />)}</div>)}
        </div>
        <p className="small muted heat-legend">Ít <span className="heat-cell l0" /><span className="heat-cell l1" /><span className="heat-cell l2" /><span className="heat-cell l3" /><span className="heat-cell l4" /> Nhiều</p>
      </section>

      <section className="chap" aria-labelledby="hh">
        <h2 id="hh" className="h-chap">Huy hiệu</h2>
        <ul className="badges">
          {p.badges.map((b) => (
            <li key={b.id} className={b.earned ? 'badge on' : 'badge'}>
              <span className="badge-ico" aria-hidden>{b.earned ? BADGE_ICON[b.id] ?? '⭐' : '🔒'}</span>
              <div><strong>{b.title}</strong><p className="small muted">{b.desc}</p></div>
              <span className="sr-only">{b.earned ? 'Đã đạt' : 'Chưa đạt'}</span>
            </li>
          ))}
        </ul>
        <p className="small muted">Huy hiệu chỉ là ghi nhận của riêng bạn. Không có bảng xếp hạng.</p>
      </section>

      <section className="chap" aria-labelledby="cc">
        <h2 id="cc" className="h-chap">Chứng chỉ</h2>
        {p.certificates.length === 0 ? <div className="notice">Hoàn thành một chương để nhận chứng chỉ.</div> : (
          <ul className="labs">{p.certificates.map((c) => (
            <li key={c.chapter}><Link className="lab-row" href={`/certificate/${c.chapter}`}><div><strong>Hoàn thành Chương {c.chapter}</strong><p className="small muted lock-note">Cấp ngày {fmtDate(c.issuedAt)}</p></div><span className="pill on">Xem chứng chỉ</span></Link></li>
          ))}</ul>
        )}
      </section>
    </>
  );
}
