import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';

// The host is the SHELL: it consumes the two remotes and owns the runtime
// override mechanism. It exposes nothing of its own.
//
// The remote `entry` URLs below are only the *baseline* (used when no
// override is present). They are registered by NAME so the runtime can later
// rewrite each remote's entry URL — see src/mf-runtime-plugin.ts. Do not treat
// these literals as the source of truth; the effective map is resolved at
// runtime from /remotes.json + URL params + sessionStorage.
export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'shell',
      remotes: {
        appOne: 'appOne@http://localhost:3001/mf-manifest.json',
        appTwo: 'appTwo@http://localhost:3002/mf-manifest.json',
      },
      shared: {
        react: { singleton: true, eager: true, requiredVersion: '17.0.2' },
        'react-dom': {
          singleton: true,
          eager: true,
          requiredVersion: '17.0.2',
        },
      },
      // Emit mf-manifest.json so this build is inspectable like the remotes.
      manifest: true,
    }),
  ],
  server: {
    port: 3000,
  },
  output: {
    // 'auto' lets chunks resolve relative to wherever the host is served from.
    // Fine for a localhost repro.
    assetPrefix: 'auto',
  },
});
