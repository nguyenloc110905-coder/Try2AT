import { ImageResponse } from 'next/og';
import { BRAND, TAGLINE } from '../lib';

export const alt = `${BRAND}: ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  const [a, b] = BRAND.split('2');
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: 'linear-gradient(135deg,#0a0c10 0%,#10161f 60%,#0f2a28 100%)', color: '#e8eaf0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 32 32"><path d="M16 2 4.5 6.4v8.3c0 7 4.7 12.8 11.5 15.1 6.8-2.3 11.5-8.1 11.5-15.1V6.4L16 2Z" fill="#5eead4" /><path d="m11.4 12.2 4.6 3.8-4.6 3.8" fill="none" stroke="#04201b" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /><path d="M17.6 20.6h4.2" stroke="#04201b" strokeWidth="2.4" strokeLinecap="round" /></svg>
          <div style={{ display: 'flex', fontSize: 56, fontWeight: 800 }}>{a}<span style={{ color: '#5eead4' }}>2</span>{b}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 88, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>
          <div>Thử tấn công.</div>
          <div style={{ color: '#5eead4' }}>Hiểu để phòng thủ.</div>
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: '#a3acbd' }}>Phòng lab bảo mật web · chỉ nhận lời mời</div>
      </div>
    ),
    size,
  );
}
