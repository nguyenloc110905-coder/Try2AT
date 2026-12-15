import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_COPY,
  DEFAULT_FONT_SCALE,
  DEFAULT_RADIUS,
  DEFAULT_SPACE,
  contrastRatio,
  type ThemeTokens,
} from '../apps/lab-shop/themes/tokens.ts';

/** THM-030: Script tạo khung theme mới cho apps/lab-shop/themes. */
export function scaffoldTheme(
  id: string,
  opts: Partial<ThemeTokens> = {},
  themesDir = join(import.meta.dirname, '..', 'apps', 'lab-shop', 'themes'),
): string {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Tên theme không hợp lệ: ${id}`);
  const file = join(themesDir, `${id}.json`);
  if (existsSync(file)) throw new Error(`Theme đã tồn tại: ${id}`);
  const theme: ThemeTokens = {
    brand: opts.brand ?? id,
    tagline: opts.tagline ?? 'Cửa hàng trực tuyến',
    bg: opts.bg ?? '#ffffff',
    fg: opts.fg ?? '#1a1a1a',
    accent: opts.accent ?? '#2563eb',
    font: opts.font ?? 'system-ui, sans-serif',
    fontScale: opts.fontScale ?? { ...DEFAULT_FONT_SCALE },
    space: opts.space ?? { ...DEFAULT_SPACE },
    radius: opts.radius ?? { ...DEFAULT_RADIUS },
    copy: opts.copy ?? { ...DEFAULT_COPY },
  };
  if (contrastRatio(theme.fg, theme.bg) < 4.5) {
    throw new Error(`Độ tương phản fg/bg của ${id} dưới chuẩn WCAG AA (4.5).`);
  }
  mkdirSync(themesDir, { recursive: true });
  writeFileSync(file, JSON.stringify(theme, null, 2) + '\n', 'utf8');
  return file;
}
