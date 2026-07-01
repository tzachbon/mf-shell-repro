import React from 'react';
import ReactDOM from 'react-dom';
import {
  registerPlugins,
  registerRemotes,
} from '@module-federation/enhanced/runtime';
import { resolveRemoteOverrides } from './mf-remote-overrides';
import { remoteOverridePlugin } from './mf-runtime-plugin';
import { App } from './App';

// Bootstrap order matters:
//
// 1. Resolve the effective remote map (baseline + sessionStorage + URL params)
//    and publish it on window.__MF_REMOTES__.
// 2. Install the runtime plugin so its beforeRequest hook is active. The hook is
//    defense-in-depth: it re-asserts the override URL on every request (e.g. if
//    window.__MF_REMOTES__ changes mid-session). It cannot fix a stale baseline
//    on its own — see the registerRemotes note below for why.
// 3. Re-register the remotes from the effective map with { force: true }. This
//    is the load-bearing fix. The rsbuild MF plugin STATICALLY declares the
//    baseline remotes (appOne@http://localhost:3001/..., etc.), and the runtime
//    registers those FIRST. registerRemotes() WITHOUT force hits MF's
//    "already registered" branch and silently no-ops, so the override URL never
//    reaches the loader — the documented display-only bug. With force:true the
//    runtime removeRemote()s the stale entry (clearing its manifest cache +
//    in-flight manifest load) and re-adds it with the override URL, making the
//    effective map the single source of truth for what loadRemote() fetches.
//    For a manifest remote the `entry` is the bare manifest URL (NOT name@<url>).
// 4. Render the shell with React 17's render() — NOT createRoot.
async function bootstrap(): Promise<void> {
  const remotes = await resolveRemoteOverrides();

  registerPlugins([remoteOverridePlugin()]);

  registerRemotes(
    Object.entries(remotes).map(([name, entry]) => ({
      name,
      // Manifest remotes take the bare manifest URL as their entry.
      entry,
    })),
    // force:true overrides the statically-registered baseline. Without it the
    // re-registration no-ops and the override URL is never fetched.
    { force: true },
  );

  const rootEl = document.getElementById('root');
  ReactDOM.render(<App />, rootEl);
}

void bootstrap();
