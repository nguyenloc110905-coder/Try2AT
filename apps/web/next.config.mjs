const portal = process.env.PORTAL_URL ?? 'http://localhost:3000';
const prod = process.env.NODE_ENV === 'production';

// Header bảo mật. Chưa đặt CSP: đăng nhập Google/Facebook qua popup cần danh sách nguồn chính xác,
// phải thử với nhà cung cấp thật trước khi bật (xem README, mục "Việc còn lại").
const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  // Popup đăng nhập Firebase cần same-origin-allow-popups; same-origin sẽ làm hỏng nó.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  ...(prod ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
];

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() { return [{ source: '/:path*', headers }]; },
  // Trình duyệt chỉ nói chuyện với web; API portal đi qua rewrite cùng origin (cookie không cần CORS).
  async rewrites() { return [{ source: '/api/:path*', destination: `${portal}/api/:path*` }]; },
};
