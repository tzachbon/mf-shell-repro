# Architecture

## Host vs remote: what the terms mean

Module Federation lets separately built JavaScript bundles share code and load each other's modules at runtime, in the same browser tab, without a build-time dependency between them.

A **remote** is a separately built application that exposes one or more modules. `packages/app-one` and `packages/app-two` are the remotes here. A **host** is an application that consumes those modules. `packages/host` is the host. The host declares which remotes it knows about (by scope name and manifest URL) in its rsbuild config. At runtime, when the host code calls `import('appOne/App')`, the MF runtime fetches the remote's manifest, finds the right chunk, and loads it.

## remoteEntry vs mf-manifest.json

Older MF setups used a `remoteEntry.js` file as the remote's entry point. The `@module-federation/rsbuild-plugin` 2.x generates both `remoteEntry.js` (for backwards compatibility) and `mf-manifest.json`. The manifest is a JSON file that lists the remote's exposed modules, their chunk URLs, and shared dependency versions. The host in this repo uses the manifest form: remote URLs in `remotes.json` and `rsbuild.config.ts` point at `mf-manifest.json`, not `remoteEntry.js`.

## React must be a singleton: why

React uses module-level mutable state — the fiber tree, the hooks dispatcher — inside a single copy of `react`. If two separate copies of `react` are loaded into the same browser tab, hook calls in the remote's components land on the remote's dispatcher while the host's renderer uses the host's dispatcher. The result is `Invalid hook call` or `ReactCurrentDispatcher is null`.

Every package declares `react` and `react-dom` in the MF `shared` block with `singleton: true`. The host additionally sets `eager: true` so it initializes the singleton before any consumer runs. With these flags, the MF runtime ensures only one copy is loaded regardless of which package declares a dependency on it.

## The async bootstrap boundary: why it exists

Every package's `src/index.ts` contains exactly one line:

```ts
import('./bootstrap');
```

This dynamic import is not optional. When `singleton: true, eager: true` is set, the MF runtime must initialize the shared singleton before any module that uses it is evaluated. Module evaluation in JavaScript is synchronous at parse time for static imports. If `index.ts` used a static `import` of `bootstrap.tsx`, and `bootstrap.tsx` statically imported `react`, then `react` would be evaluated before the MF runtime had a chance to register the singleton. The dynamic `import('./bootstrap')` defers evaluation of everything `bootstrap.tsx` imports until after the current module's synchronous setup completes, giving the MF runtime time to initialize.

Without this boundary you typically see `React is not defined` or a silent blank page caused by the hooks dispatcher being unset when the first component renders.

## RemoteBoundary: why each remote region has one

When a remote fails to load (network error, bad override URL, missing module), the MF runtime rejects the `loadRemote()` promise. React surfaces that rejection as a render error on the `React.lazy` boundary. Without a containing error boundary that error unwinds the entire React tree and blanks the page.

Each remote region in `App.tsx` is wrapped in a `RemoteBoundary` class component that catches render errors and displays "Failed to load remote." in place of the failed region. This does two things: it keeps a failing remote contained to its own region so siblings continue rendering, and it gives observable proof that an override URL is actually being consumed (a dead override URL fails the region rather than silently using the baseline).

## Two-stage remote resolution

When the host code calls `import('appOne/App')` for the first time:

1. The MF runtime looks up the registered remote named `appOne` and finds its manifest URL.
2. It fetches and parses that manifest, then fetches the relevant chunk.

Stage 1 happens at registration time. `bootstrap.tsx` calls `registerRemotes` with the effective URLs computed from the baseline plus any overrides, before the React tree mounts. Stage 2 happens lazily when `React.lazy(() => import('appOne/App'))` is first suspended.

## Override mechanism: lifecycle and files

All override logic runs in `packages/host/src`. The relevant files are:

- `mf-remote-overrides.ts` — pure logic, no side effects on the MF runtime. Fetches `remotes.json`, merges sessionStorage and query params, writes `window.__MF_REMOTES__`, and returns the effective map.
- `mf-runtime-plugin.ts` — the MF runtime plugin. Hooks `beforeRequest` to rewrite each remote's entry URL from `window.__MF_REMOTES__` at request time. Defense-in-depth, not the primary override mechanism.
- `bootstrap.tsx` — orchestrates the sequence: call `resolveRemoteOverrides`, install the plugin via `registerPlugins`, call `registerRemotes` with `force: true`, then render.

### Step-by-step override lifecycle

**Step 1: fetch baseline registry.**

`mf-remote-overrides.ts` fetches `/remotes.json`. The response is:

```json
{
  "appOne": "http://localhost:3001/mf-manifest.json",
  "appTwo": "http://localhost:3002/mf-manifest.json"
}
```

The keys are the authoritative whitelist of overridable scope names. Any query param key not in this set is silently ignored.

**Step 2: read sessionStorage.**

The key `"mf-remote-overrides"` is read from `sessionStorage`. If missing or not valid JSON, it is treated as an empty object. The value is a `Record<string, string>` mapping scope names to manifest URLs.

**Step 3: read query params.**

`URLSearchParams` parses `window.location.search`. For each key that is a registered scope name with a non-empty string value, that value is taken as the override URL. Values are not validated for reachability — an unreachable URL will fail when the remote tries to load, and the `RemoteBoundary` will catch it.

**Step 4: merge, query wins.**

Merge order (lowest to highest precedence): baseline < sessionStorage < query params. The resulting override layer (sessionStorage merged with this run's query-param overrides) is written back to `sessionStorage["mf-remote-overrides"]`, so a param override persists for the rest of the tab session. The fully-merged effective map (all registered scopes with their resolved URLs) is published on `window.__MF_REMOTES__`.

**Step 5: registerRemotes with force: true.**

This is the load-bearing step. The rsbuild MF plugin statically declares the baseline remotes at build time, and the MF runtime registers those entries before `bootstrap.tsx` runs. Calling `registerRemotes` without `force` hits an "already registered" guard and silently no-ops — the override URL never reaches the loader. With `{ force: true }`, the runtime calls `removeRemote` on the stale entry (clearing its manifest cache and any in-flight manifest load) and re-adds it with the override URL. The effective map becomes the single source of truth for what `loadRemote` fetches.

For manifest remotes the `entry` value is the bare manifest URL, not the `name@url` form used in static config.

**Step 6: install the runtime plugin.**

`registerPlugins([remoteOverridePlugin()])` installs the `beforeRequest` hook before any remote is consumed. The hook looks up each remote's scope in `window.__MF_REMOTES__` and rewrites the `entry` field on the remote object if an override exists. This is defense-in-depth: if `window.__MF_REMOTES__` changes mid-session, the hook keeps the runtime in sync. It cannot fix a stale baseline on its own — that is what step 5 does.

**Step 7: render.**

`ReactDOM.render(<App />, rootEl)` mounts the shell. Only at this point do the `React.lazy` boundaries in `App.tsx` begin resolving, triggering the `beforeRequest` hook for each remote.

## The `beforeRequest` hook

`mf-runtime-plugin.ts` exports `remoteOverridePlugin()`, which implements `ModuleFederationRuntimePlugin`. The `beforeRequest` hook receives an `args` object with:

- `id`: the requested module identifier, e.g. `"appOne"` or `"appOne/App"`.
- `options.remotes`: array of registered remotes, each with `name` and `entry` URL.

The hook extracts the leading scope from `id`, finds the matching remote in `options.remotes`, and overwrites its `entry` with the value from `window.__MF_REMOTES__` if one exists. Remotes not in the map are left untouched. The hook returns the (possibly mutated) `args` object — this is an `AsyncWaterfallHook`, so each plugin in the chain receives the previous plugin's output.

## Precedence summary

| Source | Wins over |
|---|---|
| Query param override | sessionStorage, baseline |
| sessionStorage override | baseline only |
| Baseline (`remotes.json`) | nothing (lowest precedence) |

An override applied via query param is persisted to sessionStorage and survives subsequent navigations within the same tab. To reset to baseline, clear `sessionStorage["mf-remote-overrides"]` in the browser's DevTools Application panel, then reload without params.
