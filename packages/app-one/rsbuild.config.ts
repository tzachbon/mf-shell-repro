import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';

// requiredVersion pulled from package.json so it stays in sync with the installed version.
const deps = require('./package.json').dependencies;

export default defineConfig({
  server: {
    port: 3001,
    // Cross-origin requests allowed so the host can load this remote's manifest and chunks.
    cors: true,
  },
  output: {
    // 'auto' lets rsbuild derive the publicPath from the request origin at runtime,
    // which is correct for a localhost dev/build setup with no fixed CDN URL.
    assetPrefix: 'auto',
  },
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      // MF scope name — must match the key used in the host's remotes map.
      name: 'appOne',
      // Both remoteEntry.js and mf-manifest.json are emitted at the server root.
      filename: 'remoteEntry.js',
      exposes: {
        // The only public surface: the counter widget.
        './App': './src/App.tsx',
      },
      shared: {
        react: {
          singleton: true,
          eager: true,
          requiredVersion: deps.react,
        },
        'react-dom': {
          singleton: true,
          eager: true,
          requiredVersion: deps['react-dom'],
        },
      },
    }),
  ],
});
