import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The app reads data/ and SQLite at runtime from the Node server; nothing to bundle for the browser.
  poweredByHeader: false,
};

export default nextConfig;
