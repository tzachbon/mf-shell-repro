# mf-shell-repro

A contrived, self-contained reproduction of a Module Federation host-shell and remote setup with a runtime remote-URL override mechanism. No business logic, no product names. Its purpose is to demonstrate, in a minimal shareable form, how a host application can defer remote manifest URL resolution until page load, accept per-remote URL overrides via query parameters, persist those overrides across navigation via `sessionStorage`, and rewrite remote entries at request time through an MF runtime plugin.

## Architecture summary

- **Three packages** live under `packages/`: `host`, `app-one`, and `app-two`. All are npm workspaces declared in the repo root.
- **`packages/host`** is the MF host (MF name `shell`). It consumes both remotes and exposes nothing.
- **`packages/app-one`** is MF remote `appOne`. Runs on port 3001, exposes one module: `./App` (a counter widget).
- **`packages/app-two`** is MF remote `appTwo`. Runs on port 3002, exposes one module: `./App` (a clock widget).
- **The host renders a top bar** ("Shell Host") and two regions below it. Each region lazy-loads the corresponding remote's `./App` via `React.lazy` and `Suspense`. Each region is wrapped in a `RemoteBoundary` error boundary so a failed remote is contained to its own region and does not blank the page.
- **Remote URLs are not baked into the bundle.** At page load, `bootstrap.tsx` fetches `packages/host/public/remotes.json` to get the baseline registry (`{ "appOne": "...", "appTwo": "..." }`). This is the authoritative list of known remote scopes.
- **Query parameters override the baseline.** A param whose key matches a registered scope name replaces that scope's manifest URL for the current load. Unknown params are silently ignored.
- **`sessionStorage` persists overrides across navigations.** After merging query params, the override layer is written to `sessionStorage["mf-remote-overrides"]`. On subsequent loads without params, the persisted overrides are applied. Query params always win over sessionStorage.
- **`window.__MF_REMOTES__`** holds the fully-merged effective map (scope name to manifest URL) after resolution, set before any remote is consumed.
- **`registerRemotes` with `force: true`** is the load-bearing fix. The rsbuild MF plugin statically declares baseline remotes during build, and the MF runtime registers those first. Calling `registerRemotes` without `force` hits an "already registered" branch and silently no-ops, so the override URL never reaches the loader. With `force: true`, the runtime clears the stale entry and re-adds it with the override URL.
- **An MF runtime plugin (`beforeRequest` hook)** rewrites each remote's entry URL from `window.__MF_REMOTES__` at request time. This is defense-in-depth, not the primary fix; the `registerRemotes` call above is what makes the override authoritative.
- **`react` and `react-dom` are declared as `singleton: true, eager: true`** in every package's MF shared config. This ensures all three packages share a single React instance.
- **Every `index.ts`** contains only `import('./bootstrap')`. This async boundary is mandatory for MF singleton initialization to work correctly under `eager: true`.

## Stack and exact versions

| Package | Version |
|---|---|
| `@rsbuild/core` | 2.1.2 |
| `@rsbuild/plugin-react` | 2.1.0 |
| `@module-federation/rsbuild-plugin` | 2.6.0 |
| `@module-federation/enhanced` | 2.6.0 |
| `react` | 17.0.2 |
| `react-dom` | 17.0.2 |
| `typescript` | 5.9.3 |
| `concurrently` | 10.0.3 |
| Node | >= 18 recommended |

The rspack bundler is pulled in transitively by `@rsbuild/core`. All versions are pinned in each package's `package.json`.

## Run it

Install from the repo root (installs all three workspaces):

```
npm install
```

Start all three dev servers simultaneously:

```
npm run dev
```

This runs `host` (port 3000), `app-one` (port 3001), and `app-two` (port 3002) in parallel using `concurrently`. To start individual packages:

```
npm run dev:host
npm run dev:app-one
npm run dev:app-two
```

Open the host in a browser:

```
http://localhost:3000
```

You should see a "Shell Host" bar at the top, an App One region with a counter, and an App Two region with a clock.

## Override contract

The override system lets you point any registered remote scope at a different manifest URL for a given page load.

- **Key:** the remote scope name, exactly as registered (`appOne` or `appTwo`).
- **Value:** the full URL to that remote's `mf-manifest.json`. The override swaps the URL a given scope loads from. It is not a tool for loading a different remote's modules under another remote's name.
- **One query parameter per remote.** You can override one or both in the same URL.
- **Only registered scopes are honored.** Keys that do not appear in `remotes.json` are silently ignored. Malformed or empty values are also silently ignored. The shell chrome never crashes on an invalid override.
- **Query params win over sessionStorage.** If both are present for the same scope, the query param takes effect.
- **Overrides persist in `sessionStorage`.** After a page load with override params, subsequent loads of the same tab (without params) still apply the override. The storage key is `mf-remote-overrides`. To clear overrides, remove that key from `sessionStorage` in the browser's DevTools Application panel, or open a new tab.
- **`window.__MF_REMOTES__`** always reflects the effective map after resolution. Inspect it in the browser console to confirm which URL each scope resolved to.

**Example: point `appOne` at an alternate build running on port 4001.**

To run a labeled alternate build locally: `npm run build:app-one && npm run demo:alt` (serves on port 4001). See [`docs/RUNTIME-OVERRIDE-NOTES.md`](docs/RUNTIME-OVERRIDE-NOTES.md) for implementation detail on why `registerRemotes({ force: true })` is required.

```
http://localhost:3000/?appOne=http://localhost:4001/mf-manifest.json
```

`appTwo` is unaffected and uses its baseline URL from `remotes.json`. Effective map:

```json
{
  "appOne": "http://localhost:4001/mf-manifest.json",
  "appTwo": "http://localhost:3002/mf-manifest.json"
}
```

**Example: override both scopes.**

```
http://localhost:3000/?appOne=http://localhost:4001/mf-manifest.json&appTwo=http://localhost:4002/mf-manifest.json
```

**Example: unknown param (silently ignored, shell still loads).**

```
http://localhost:3000/?unknownScope=http://localhost:9999/mf-manifest.json
```

## Verified

Confirmed in a browser against locally running dev servers:

- **Baseline:** both App One and App Two regions load normally at `http://localhost:3000`.
- **Dead override URL:** navigating with `?appOne=http://localhost:9999/mf-manifest.json` (nothing serving on 9999) causes only the App One region to show "Failed to load remote." The App Two region continues to render. This confirms the override is consumed (it does not silently fall back to the baseline), and the `RemoteBoundary` contains the failure.
- **Alternate build:** pointing `appOne` at a second `app-one` build served from port 4001 (`?appOne=http://localhost:4001/mf-manifest.json`) loads that alternate build in the App One region. `window.__MF_REMOTES__.appOne` in the console reflects the override URL.
- **sessionStorage persistence:** after loading with a `?appOne=` param, navigating to `http://localhost:3000` (no params) continues to apply the override. `sessionStorage["mf-remote-overrides"]` contains the persisted map.
