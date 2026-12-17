const portal = process.env.PORTAL_API_URL ?? process.env.PORTAL_URL ?? 'http://localhost:3000';
/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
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
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ];
  },
};
