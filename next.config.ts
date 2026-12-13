import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // bcryptjs and Prisma run only on the Node runtime in route handlers.
  serverExternalPackages: ['@prisma/client', 'bcryptjs'],
  devIndicators: false,
  poweredByHeader: false,
};

export default nextConfig;
