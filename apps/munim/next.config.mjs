import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { externalDir: true }, // @core/* lives in ../../packages/core
  serverExternalPackages: ['unpdf'],
  // packages/core has no node_modules of its own: resolve its imports (@anthropic-ai/sdk, unpdf) from this app's
  webpack(config, { isServer }) {
    // the phone reaches Claude through this app's own relay, never directly: leave the SDK (95 KB) out of what it downloads (D-175)
    if (!isServer) config.resolve.alias[path.resolve('node_modules/@anthropic-ai/sdk')] = false; // by its path: tsconfig's paths resolve the name first
    config.resolve.modules = [path.resolve('node_modules'), ...(config.resolve.modules ?? ['node_modules'])]; return config;
  },
  outputFileTracingIncludes: { '/api/**': ['../../packages/core/data/**/*'], '/welcome': ['../../packages/core/data/**/*'] },
  async headers() {
    return [{ source: '/fonts/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }, { source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
      { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' },
    ] }];
  },
};
export default nextConfig;
