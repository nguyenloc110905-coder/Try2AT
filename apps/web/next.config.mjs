const portal = process.env.PORTAL_API_URL ?? process.env.PORTAL_URL ?? 'http://localhost:3000';
const isProd = process.env.NODE_ENV === 'production';

// SEC-005 / SEC-006 / SEC-007: Environment-aware CSP compatible with Next.js App Router and Firebase Auth popups.
// Only non-production dev environments include 'unsafe-eval' (webpack HMR) and localhost/127.0.0.1 lab origins.
const scriptSrc = isProd
  ? "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com"
  : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com";

const devLabOrigins = isProd ? [] : ['http://127.0.0.1:4100', 'http://localhost:4100'];

const extraFrameOrigins = [process.env.LAB_ORIGIN, process.env.LAB_ORCHESTRATOR_URL]
  .filter(Boolean)
  .map((raw) => {
    try {
      const parsed = new URL(raw);
      if (isProd && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return '';
      }
      return parsed.origin;
    } catch {
      return '';
    }
  })
  .filter(Boolean);
const targetOrigins = [...new Set([...devLabOrigins, ...extraFrameOrigins])];

const frameSrcDirective = `frame-src ${Array.from(
  new Set(["'self'", ...targetOrigins, 'https://*.firebaseapp.com', 'https://accounts.google.com']),
).join(' ')}`;

const styleSrcDirective = `style-src ${Array.from(
  new Set([
    "'self'",
    "'unsafe-inline'",
    'https://fonts.googleapis.com',
    ...devLabOrigins,
    ...extraFrameOrigins,
    'https://*.labs-try2at.net',
  ]),
).join(' ')}`;

const webCsp = [
  "default-src 'self'",
  scriptSrc,
  styleSrcDirective,
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https: blob:",
  `connect-src 'self' ${targetOrigins.join(' ')} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com https://*.googleapis.com`,
  frameSrcDirective,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const cspHeaderKey =
  process.env.CSP_REPORT_ONLY === '1'
    ? 'Content-Security-Policy-Report-Only'
    : 'Content-Security-Policy';

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // The local admin console builds beside `npm run dev`, so the two must not share a folder.
  // A lab check started there can also outlast the usual 30 seconds.
  ...(process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'local'
    ? { distDir: '.next-admin', experimental: { proxyTimeout: 240_000 } }
    : {}),
  // Trình duyệt chỉ nói chuyện với web; API portal đi qua rewrite cùng origin (cookie không cần CORS).
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${portal}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: cspHeaderKey, value: webCsp },
        ],
      },
    ];
  },
};
