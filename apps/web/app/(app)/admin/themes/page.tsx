'use client';
import { useState } from 'react';
import Badge from '../../../../components/Badge';
import { LAB_THEMES, contrastRatio } from '../../../../lib/lab-themes';

/** THM-029: Trang nội bộ (chỉ giảng viên) xem thử và so sánh nhanh 4 theme lab-shop cạnh nhau. */
export default function AdminThemesPreviewPage() {
  const [compact, setCompact] = useState(false);

  return (
    <section aria-labelledby="adm-themes-title">
      <div className="page-head">
        <div>
          <h1 id="adm-themes-title" className="h-page">
            Xem thử bộ theme lab (nội bộ)
          </h1>
          <p className="muted">
            So sánh trực tiếp 4 giao diện cửa hàng lab cạnh nhau: màu sắc, phông chữ, độ tương phản
            WCAG và thẻ sản phẩm mẫu.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setCompact((v) => !v)}>
          {compact ? 'Chế độ đầy đủ' : 'Chế độ gọn (2x2)'}
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact
            ? 'repeat(auto-fit, minmax(280px, 1fr))'
            : 'repeat(auto-fit, minmax(420px, 1fr))',
          gap: '20px',
          marginTop: '16px',
        }}
      >
        {LAB_THEMES.map((t) => {
          const textContrast = contrastRatio(t.fg, t.bg);
          const btnContrast = contrastRatio(t.accentInk, t.accent);
          return (
            <article
              key={t.id}
              aria-label={`Theme ${t.brand}`}
              style={{
                background: t.bg,
                color: t.fg,
                fontFamily: t.font,
                borderRadius: '14px',
                border: '1px solid var(--line)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <header
                style={{
                  padding: '16px 20px',
                  borderBottom: `1px solid ${t.accent}33`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{t.brand}</div>
                  <div style={{ fontSize: '0.85rem', opacity: 0.8 }}>{t.tagline}</div>
                </div>
                <span
                  style={{
                    background: t.accent,
                    color: t.accentInk,
                    padding: '4px 10px',
                    borderRadius: '999px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t.sector}
                </span>
              </header>

              <div style={{ padding: '16px 20px', display: 'grid', gap: '12px', flex: 1 }}>
                {t.sampleItems.map((item) => (
                  <div
                    key={item.name}
                    style={{
                      background: t.surface,
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${t.fg}1f`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                      <div style={{ fontSize: '0.82rem', opacity: 0.75 }}>{item.meta}</div>
                    </div>
                    <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 700 }}>{item.price}</div>
                      <span
                        style={{
                          display: 'inline-block',
                          marginTop: '4px',
                          background: t.accent,
                          color: t.accentInk,
                          padding: '3px 9px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                        }}
                      >
                        Thêm vào giỏ
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <footer
                style={{
                  padding: '12px 20px',
                  background: 'var(--bg2)',
                  color: 'var(--fg)',
                  fontFamily: 'var(--sans)',
                  fontSize: '0.82rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTop: '1px solid var(--line)',
                }}
              >
                <span>
                  <code>{t.id}</code> · nền <code>{t.bg}</code> · nhấn <code>{t.accent}</code>
                </span>
                <span style={{ display: 'inline-flex', gap: '6px' }}>
                  <Badge
                    label={`Chữ ${textContrast}:1`}
                    tone={textContrast >= 4.5 ? 'success' : 'danger'}
                  />
                  <Badge
                    label={`Nút ${btnContrast}:1`}
                    tone={btnContrast >= 4.5 ? 'success' : 'danger'}
                  />
                </span>
              </footer>
            </article>
          );
        })}
      </div>
    </section>
  );
}
