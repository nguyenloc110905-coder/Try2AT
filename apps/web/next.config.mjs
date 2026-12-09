const portal = process.env.PORTAL_URL ?? 'http://localhost:3000';
/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // Trình duyệt chỉ nói chuyện với web; API portal đi qua rewrite cùng origin (cookie không cần CORS).
  async rewrites() { return [{ source: '/api/:path*', destination: `${portal}/api/:path*` }]; },
};
