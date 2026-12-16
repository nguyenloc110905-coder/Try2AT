export interface LabThemePreview {
  id: 'minimart' | 'fashion' | 'electronics' | 'bookstore';
  brand: string;
  sector: string;
  tagline: string;
  bg: string;
  surface: string;
  fg: string;
  accent: string;
  accentInk: string;
  font: string;
  sampleItems: readonly { name: string; price: string; meta: string }[];
}

export const LAB_THEMES: readonly LabThemePreview[] = [
  {
    id: 'minimart',
    brand: 'MiniMart',
    sector: 'Tạp hóa online',
    tagline: 'Tạp hoá online, giao trong ngày',
    bg: '#fff8ee',
    surface: '#ffffff',
    fg: '#2b2118',
    accent: '#c2410c',
    accentInk: '#ffffff',
    font: 'Georgia, "Times New Roman", serif',
    sampleItems: [
      { name: 'Gạo ST25 Sóc Trăng túi 5kg', price: '175.000đ', meta: 'Sóc Trăng · HSD 12 tháng' },
      { name: 'Sữa tươi TH true MILK 1L', price: '41.000đ', meta: 'Nghệ An · Hộp 1 lít' },
    ],
  },
  {
    id: 'fashion',
    brand: 'Linen & Loom',
    sector: 'Cửa hàng thời trang',
    tagline: 'Tối giản bền vững cho tủ đồ hằng ngày',
    bg: '#f7f5f0',
    surface: '#ffffff',
    fg: '#1c1917',
    accent: '#1f4d3a',
    accentInk: '#ffffff',
    font: '"Segoe UI", system-ui, -apple-system, sans-serif',
    sampleItems: [
      { name: 'Áo sơ mi linen tay dài cổ trụ', price: '489.000đ', meta: 'Cỡ S–XL · 3 màu' },
      { name: 'Quần jeans ống đứng cổ điển', price: '599.000đ', meta: 'Cỡ 28–34 · 2 màu' },
    ],
  },
  {
    id: 'electronics',
    brand: 'VoltTech',
    sector: 'Cửa hàng điện tử',
    tagline: 'Thiết bị công nghệ chuẩn thông số, bảo hành minh bạch',
    bg: '#0f172a',
    surface: '#1e293b',
    fg: '#f1f5f9',
    accent: '#38bdf8',
    accentInk: '#082f49',
    font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    sampleItems: [
      {
        name: 'Laptop VoltBook 14 Pro i5 16GB/512GB',
        price: '17.990.000đ',
        meta: 'BH 24 tháng · NVMe Gen4',
      },
      { name: 'Củ sạc nhanh GaN 65W 3 cổng', price: '690.000đ', meta: 'BH 18 tháng · PD 3.0' },
    ],
  },
  {
    id: 'bookstore',
    brand: 'Hiệu Sách Phố Cổ',
    sector: 'Nhà sách',
    tagline: 'Chọn lọc sách hay, giao tận tay người đọc',
    bg: '#faf6ef',
    surface: '#fffdf9',
    fg: '#292524',
    accent: '#7c2d12',
    accentInk: '#ffffff',
    font: 'Georgia, Cambria, "Times New Roman", serif',
    sampleItems: [
      { name: 'Nhập Môn Bảo Mật Ứng Dụng Web', price: '245.000đ', meta: 'Nguyễn Minh Quân · 2024' },
      { name: 'Tư Duy Nhanh Và Chậm', price: '219.000đ', meta: 'Daniel Kahneman · 2023' },
    ],
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** Tính tỷ lệ tương phản WCAG 2.1 giữa hai màu hex. */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relLuminance(hexToRgb(hexA));
  const l2 = relLuminance(hexToRgb(hexB));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}
