import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';

// requiredVersion sourced from package.json so it stays in sync automatically
const deps = require('./package.json').dependencies;

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'appTwo',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App',
      },
      shared: {
        react: { singleton: true, eager: true, requiredVersion: deps.react },
        'react-dom': { singleton: true, eager: true, requiredVersion: deps['react-dom'] },
      },
    }),
  ],
  server: {
    port: 3002,
  },
  output: {
    assetPrefix: 'auto',
  },
});
