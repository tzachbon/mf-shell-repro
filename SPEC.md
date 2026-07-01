# mf-shell-repro — Specification (single source of truth)

A minimal, fully-public reproduction of a Module Federation **host + two remotes** setup whose
distinguishing feature is a **runtime remote-URL override**: the host resolves remote entry URLs at
runtime from a fetched JSON registry, and lets URL query params override any registered remote's entry
before Module Federation fetches it. The override is **plain runtime JavaScript** — NOT a build/bundler plugin.

This document is authoritative. Authoring agents MUST follow it exactly. Where it conflicts with intuition,
the spec wins.

---

## 1. Pinned versions (exact, mutually compatible, resolved from the public npm registry)

| Package | Version | Where |
|---|---|---|
| `@rsbuild/core` | `2.1.2` | all 3 packages (devDep) |
| `@rsbuild/plugin-react` | `2.1.0` | all 3 packages (devDep) |
| `@module-federation/rsbuild-plugin` | `2.6.0` | all 3 packages (devDep) |
| `@module-federation/enhanced` | `2.6.0` | host only (dep) — provides `@module-federation/enhanced/runtime` |
| `react` | `17.0.2` | all 3 packages (dep) |
| `react-dom` | `17.0.2` | all 3 packages (dep) |
| `@types/react` | `^17.0.93` | all 3 packages (devDep) |
| `@types/react-dom` | `^17.0.26` | all 3 packages (devDep) |
| `typescript` | `5.9.3` | root (devDep) |
| `concurrently` | `10.0.3` | root (devDep) — parallel `dev` |

Compatibility notes (verified via `npm view`):
- `@rsbuild/plugin-react@2.1.0` peer: `@rsbuild/core@^2.0.0`.
- `@module-federation/rsbuild-plugin@2.6.0` peer: `@rsbuild/core@^1.3.21 || ^2.0.0-0` → satisfied by `2.1.2`.
- `@module-federation/rsbuild-plugin@2.6.0` bundles `@module-federation/enhanced@2.6.0` + `@module-federation/sdk@2.6.0`,
  so the runtime-plugin import (`@module-federation/enhanced/runtime`) is version-aligned with the build plugin.
- `@rsbuild/core@2.1.2` sits on `@rspack/core@2.1.2` internally; do NOT add `@rspack/core` directly — rsbuild owns it.

> Substitution note: the reference architecture mentioned rsbuild/rspack ~1.7.x and MF runtime ~0.x. Those are
> EOL relative to the current registry. The whole 2.x line (rsbuild 2.1.2 + plugin-react 2.1.0 + MF 2.6.0) is the
> current mutually-compatible stable set and is what is pinned here, so `npm install && npm run build` succeeds today.
> Behavior (singleton+eager React 17, runtime override, manifest emission) is identical to the reference.

---

## 2. File tree

```
mf-shell-repro/
  .gitignore
  package.json                      # root, private, npm workspaces ["packages/*"], dev/build scripts
  tsconfig.base.json                # jsx react-jsx, strict, moduleResolution bundler
  SPEC.md                           # this file
  packages/
    host/                           # MF name "shell" — the CONSUMER (exposes nothing)
      package.json
      tsconfig.json                 # extends ../../tsconfig.base.json
      rsbuild.config.ts             # port 3000, MF plugin: name shell, remotes by NAME (placeholder URLs), shared
      public/
        remotes.json                # baseline registry { appOne, appTwo } -> manifest URLs
      src/
        index.ts                    # async boundary: import('./bootstrap') ONLY
        bootstrap.tsx               # registry fetch + override merge + register MF runtime plugin + render()
        mf-runtime.ts               # MF runtime plugin: beforeRequest/resolveRemote rewrites entry from window map
        remote-overrides.ts         # pure logic: URLSearchParams + sessionStorage merge -> effective map
        App.tsx                     # "Shell Host" top bar + two lazy regions (appOne/App, appTwo/App)
        remotes.d.ts                # ambient module decls for "appOne/App", "appTwo/App"
    app-one/                        # MF name "appOne" — REMOTE, exposes "./App"
      package.json
      tsconfig.json
      rsbuild.config.ts             # port 3001, MF plugin: name appOne, exposes ./App, shared
      src/
        index.ts                    # import('./bootstrap')
        bootstrap.tsx               # standalone render of App (for running app-one alone)
        App.tsx                     # trivial counter widget
    app-two/                        # MF name "appTwo" — REMOTE, exposes "./App"
      package.json
      tsconfig.json
      rsbuild.config.ts             # port 3002, MF plugin: name appTwo, exposes ./App, shared
      src/
        index.ts                    # import('./bootstrap')
        bootstrap.tsx               # standalone render of App
        App.tsx                     # trivial clock/static widget
```

---

## 3. Module Federation config shape

All three use `@module-federation/rsbuild-plugin`'s `pluginModuleFederation(config)` inside
`rsbuild.config.ts`, plus `@rsbuild/plugin-react`. `filename` is the remote entry; the manifest
`mf-manifest.json` is emitted automatically by the plugin alongside it.

### Shared block (identical in all three)
```ts
shared: {
  react: { singleton: true, eager: true, requiredVersion: deps.react },
  'react-dom': { singleton: true, eager: true, requiredVersion: deps['react-dom'] },
}
```
- `deps` = `require('./package.json').dependencies` (so `requiredVersion` comes FROM package.json).
- `singleton: true`, `eager: true`. **`strictVersion` is NOT set** (left default/false).

### Host — `packages/host/rsbuild.config.ts`
```ts
pluginModuleFederation({
  name: 'shell',
  // remotes registered BY NAME with placeholder URLs; real URL resolved at runtime (see §4).
  // The MF runtime plugin (src/mf-runtime.ts) rewrites the entry before fetch.
  remotes: {
    appOne: 'appOne@http://localhost:3001/mf-manifest.json',
    appTwo: 'appTwo@http://localhost:3002/mf-manifest.json',
  },
  shared: { /* shared block above */ },
})
```
- Host **exposes nothing** and has **no `filename`** requirement for consumption, but the plugin still
  emits a host `remoteEntry.js` + `mf-manifest.json`; that is expected and harmless.
- The placeholder URLs above are only a static fallback. The authoritative URLs come from
  `public/remotes.json` at runtime and may be overridden per §4. Do NOT hard-code environment URLs as the
  contract — treat these as defaults the runtime layer replaces.

### Remote — `packages/app-one/rsbuild.config.ts` (app-two identical except name/port)
```ts
pluginModuleFederation({
  name: 'appOne',                       // app-two: 'appTwo'
  filename: 'remoteEntry.js',
  exposes: { './App': './src/App.tsx' },
  shared: { /* shared block above */ },
})
```
- Emits `remoteEntry.js` AND `mf-manifest.json` at the server root (`/`), so:
  - app-one: `http://localhost:3001/mf-manifest.json`, `http://localhost:3001/remoteEntry.js`
  - app-two: `http://localhost:3002/mf-manifest.json`, `http://localhost:3002/remoteEntry.js`

### Dev server / ports
| Package | name | port | manifest URL |
|---|---|---|---|
| host | `shell` | 3000 | `http://localhost:3000/mf-manifest.json` |
| app-one | `appOne` | 3001 | `http://localhost:3001/mf-manifest.json` |
| app-two | `appTwo` | 3002 | `http://localhost:3002/mf-manifest.json` |

- Plain `http` on `localhost`. No TLS, no custom hostnames.
- `server.port` set in each `rsbuild.config.ts`. `output.publicPath: 'auto'` (fine for localhost).
- Dev servers must allow cross-origin requests so the host can fetch each remote's manifest
  (rsbuild dev server serves permissive CORS by default; do not lock it down).

---

## 4. The override mechanism (the important part) — exact contract

This is **plain runtime JavaScript** in the host. No rspack/rsbuild plugin participates. Sequence, in `bootstrap.tsx`,
runs to completion **before** the host React app mounts and **before** MF consumes any remote:

1. **Read query params.** Parse `window.location.search` with `URLSearchParams`.
2. **Fetch the baseline registry.** `fetch('/remotes.json')` → `{ appOne: <url>, appTwo: <url> }`. This is the set of
   **registered remote scope names** and their default manifest URLs. Treat the keys of this object as the
   authoritative whitelist of overridable scopes.
3. **Compute overrides from query params.** For every query-param `key` that **matches a registered scope name**
   (a key present in the baseline registry), take its `value` as the override URL (a full URL to that remote's
   `mf-manifest.json`). Params whose key is not a registered scope are **ignored silently** (no throw). An empty or
   obviously malformed value is ignored silently too.
4. **Merge with sessionStorage, query wins.**
   - Read persisted overrides from `sessionStorage` key `"mf-remote-overrides"` (JSON object scope→url; if missing or
     unparseable, treat as `{}`).
   - Merge order (lowest→highest precedence): **baseline registry** < **sessionStorage overrides** < **query-param overrides**.
   - Persist the resulting *override* layer (sessionStorage overrides updated with this run's query-param overrides)
     back to `sessionStorage["mf-remote-overrides"]` as JSON, so a later navigation without params still honors them.
   - **Query params always win** over both sessionStorage and baseline for the current run.
5. **Publish the effective map.** Store the fully-merged effective map (every registered scope → its effective URL)
   on `window.__MF_REMOTES__` (type `Record<string, string>`).
6. **Register the MF runtime plugin** (`@module-federation/enhanced/runtime`) BEFORE any remote is consumed. The plugin
   exposes a `beforeRequest` (and/or `resolveRemote`) hook that, for each remote about to be requested, looks up the
   remote's scope name in `window.__MF_REMOTES__` and **rewrites that remote's entry URL** to the effective URL.
   Remotes with no entry in the map (should not happen, since the map covers all registered scopes) **fall through to
   the baseline untouched**. The hook must never throw on an unknown/missing remote — it returns the args unchanged.
7. **Mount.** Only after steps 1–6, render the host `App` with React 17 `ReactDOM.render(<App/>, rootEl)`
   (NOT `createRoot`).

### Query-param contract
- **KEY** = the remote **scope name** exactly as registered (e.g. `appOne`, `appTwo`).
- **VALUE** = full URL to that remote's `mf-manifest.json`.
- One param per remote. Only registered scopes are honored; everything else ignored silently.
- Example:
  `http://localhost:3000/?appOne=http://localhost:3001/mf-manifest.json&appTwo=https://example.test/some/mf-manifest.json`

### Constants (use these literal names)
- sessionStorage key: `"mf-remote-overrides"`
- window global: `window.__MF_REMOTES__` (declared in `remotes.d.ts` / a global `.d.ts`)
- registry path fetched at runtime: `/remotes.json`

---

## 5. Async bootstrap boundary (required)

- Every package's `src/index.ts` contains **only**: `import('./bootstrap');` (dynamic import, nothing else).
- This async boundary is mandatory for `eager: true` shared singletons to initialize correctly under MF.
- Host `bootstrap.tsx` performs §4 then renders. Remote `bootstrap.tsx` renders its own `App` standalone
  (so each remote is independently runnable at its port for manual checks).

---

## 6. Rendering (required)

- React **17** APIs only. Use `import ReactDOM from 'react-dom'; ReactDOM.render(<App/>, document.getElementById('root'))`.
- Do **NOT** use `react-dom/client` / `createRoot`.
- Each package needs an HTML root element `#root`. rsbuild auto-generates `index.html` with a `#root` div by default;
  rely on that (no custom template needed). If a template is added it must contain `<div id="root"></div>`.

---

## 7. UI (trivial placeholders only — no business logic, no product names)

- **host `App.tsx`**: a top bar with the text `Shell Host`, and two regions that each `React.lazy(() => import('appOne/App'))`
  and `import('appTwo/App')`, wrapped in `<React.Suspense fallback={...}>`. Label the regions plainly (e.g. "Region: appOne").
- **app-one `App.tsx`**: a trivial counter (a number + an increment button).
- **app-two `App.tsx`**: a trivial clock (ticking time via `setInterval`) or a static widget.
- No external/business names anywhere.

---

## 8. Commands

```bash
npm install                 # root install hoists workspace deps
npm run dev                 # concurrently runs host(3000)+app-one(3001)+app-two(3002)
npm run dev:host            # just host
npm run dev:app-one         # just app-one
npm run dev:app-two         # just app-two
npm run build               # build all workspaces
```

Manual verification of the override: start all three, open
`http://localhost:3000/`, confirm both regions load; then open
`http://localhost:3000/?appOne=http://localhost:3001/mf-manifest.json`
and confirm `window.__MF_REMOTES__.appOne` reflects the param and the region still loads. Pass a bogus URL value to
confirm silent fallback / no crash of the shell chrome.
