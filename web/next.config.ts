import type { NextConfig } from 'next';

interface WebpackConfig {
  resolve: { extensionAlias?: Record<string, string[]> };
}

const config: NextConfig = {
  transpilePackages: ['@showtape/platform'],
  // The SDK loads drivers at run time, which bundling breaks.
  serverExternalPackages: ['@ductape/sdk'],
  poweredByHeader: false,
  // The workspace packages import TypeScript files by their .js names, which Turbopack cannot follow.
  webpack: (webpack: WebpackConfig) => {
    webpack.resolve.extensionAlias = { '.js': ['.ts', '.js'] };
    return webpack;
  },
};

export default config;
