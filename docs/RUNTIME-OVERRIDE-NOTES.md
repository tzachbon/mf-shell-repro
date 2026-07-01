# Runtime Remote-URL Override: Implementation Notes

When wiring a runtime remote-URL override on Module Federation, there is one
detail that determines whether the override actually takes effect at load time.

## Topology

The build-time MF plugin (here: `@module-federation/rsbuild-plugin`) statically
declares baseline remotes in the compiled bundle. When the page loads, the MF
runtime reads those declarations and registers each remote immediately, before
any application code runs. The host's `remotes.json` (served at runtime from
`public/`) records the same baseline URLs and is the starting point for the
override resolver.

At bootstrap, three layers are merged to produce an effective remote map:

1. **Baseline** from `public/remotes.json`, keyed by scope name.
2. **Persisted overrides** from `sessionStorage["mf-remote-overrides"]`, applied
   over the baseline. These survive navigation within the tab.
3. **URL query params** (`?appOne=<url>`), applied last. These win over both
   baseline and sessionStorage, and are written back to sessionStorage so they
   persist for subsequent loads in the same tab.

Only keys that appear in the baseline are honored; unknown params are silently
discarded so the shell never crashes on a malformed URL.

The resolved effective map is published on `window.__MF_REMOTES__` so the
runtime plugin and the browser console can inspect it.

## The Load-Bearing Step: `registerRemotes` with `force: true`

`@module-federation/enhanced`'s `registerRemotes()` will not replace a remote
name that is already registered unless you pass `{ force: true }`.

Because the build-time plugin already registered the baseline remotes before
bootstrap runs, calling `registerRemotes(effectiveMap)` without the flag hits
an "already registered" branch and silently no-ops. The override URL is stored
in your application state, but the MF loader keeps fetching from the baseline
entry. The UI may reflect the override URL while the actual remote chunk comes
from the original server, which is misleading and hard to debug.

With `{ force: true }`, the runtime calls `removeRemote()` on the existing
entry (clearing its cached manifest and any in-flight manifest fetch), then
re-adds it at the override URL. From that point, `loadRemote()` resolves
against the override URL.

```ts
// bootstrap.tsx — must run before any loadRemote() call.
registerRemotes(
  Object.entries(effectiveMap).map(([name, entry]) => ({ name, entry })),
  { force: true },
);
```

For manifest-mode remotes, `entry` is the bare manifest URL
(`http://localhost:4001/mf-manifest.json`), not the `name@url` form used by
legacy remoteEntry remotes.

## Why a `beforeRequest` Plugin Alone Is Not Sufficient

A runtime plugin's `beforeRequest` hook fires on every remote load and can
rewrite the entry URL at request time. This is useful as defense-in-depth (it
keeps the entry in sync if `window.__MF_REMOTES__` changes mid-session), but it
cannot fix a stale baseline on its own.

The reason: the hook operates on `host.options.remotes`, the same array that
`registerRemotes(force:true)` mutates. Without the force re-registration, the
runtime resolves manifests from the original entry before the hook ever fires
for the first load. The `force:true` re-registration is the step that makes
the loader's source of truth match the effective map. The plugin then keeps it
consistent for any subsequent dynamic loads.

## Lifecycle and Ordering

The effective map must be computed and `registerRemotes(force:true)` must be
called **before** any `loadRemote()` invocation. A typical ordering:

1. Fetch baseline (`remotes.json`).
2. Merge sessionStorage and URL params to produce the effective map.
3. Publish effective map on `window.__MF_REMOTES__`.
4. `registerPlugins([remoteOverridePlugin()])`.
5. `registerRemotes(effectiveMap, { force: true })`.
6. Render the shell (which triggers lazy `loadRemote()` calls via `React.lazy`).

Steps 4 and 5 can be swapped; what matters is that both complete before step 6.

## Resilience: Error Boundaries Per Remote Region

When a remote is pointed at an unreachable or invalid URL, `loadRemote()` rejects
its promise. Without an error boundary, React unwinds the error up the tree and
blanks the entire shell. Wrapping each remote's render region in a
`React.Component`-based error boundary (class component, since React does not
yet support error boundaries as function components) keeps a failing remote
contained to its own region. Sibling remotes continue to render normally.

```tsx
// Minimal error boundary (React 17+).
class RemoteBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(e) { return { error: e }; }
  render() {
    if (this.state.error) return <div>Failed to load remote.</div>;
    return this.props.children;
  }
}
```

## How to Observe That the Override Is Consumed

Three checks cover the full behavioral surface:

1. **Baseline load.** With no query params, both remotes render from their
   baseline URLs. `window.__MF_REMOTES__` in the browser console shows the
   baseline map.

2. **Dead URL test.** Add `?appOne=http://localhost:9999/mf-manifest.json`
   (nothing running on 9999). Only the App One region shows an error. The other
   remote continues rendering. This confirms the override was consumed by the
   loader (not silently ignored), and that the error boundary isolates the
   failure. If the baseline were still in effect, App One would render normally
   from its original URL.

3. **Alternate build test.** Point a scope at a second, relabeled build of the
   same remote (see `npm run demo:alt` in this repo). The relabeled content
   appears in the App One region while App Two is unaffected.
   `window.__MF_REMOTES__.appOne` reflects the override URL.

Test 2 is the definitive proof: a broken override silently falls back to the
baseline and the remote still renders, so the error would never appear. The
appearance of the contained failure (and only that failure) confirms the loader
is using the override URL.
