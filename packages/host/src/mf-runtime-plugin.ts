// ---------------------------------------------------------------------------
// Module Federation runtime plugin: re-asserts each remote's entry URL from the
// effective map published on window.__MF_REMOTES__ (see mf-remote-overrides.ts).
//
// ROLE: defense-in-depth, NOT the primary override mechanism. The authoritative
// override happens in bootstrap.tsx via registerRemotes(effective,{force:true}),
// which mutates host.options.remotes — the array the runtime actually reads when
// resolving a remote. This hook simply keeps that array in sync if the effective
// map changes after registration (it operates on the SAME host.options.remotes
// objects), so the override survives any later in-session change.
//
// We hook `beforeRequest`, the async-waterfall hook the runtime calls before it
// resolves a remote. Its argument is `{ id, options, origin }`:
//   - `id`      the requested module, e.g. "appOne" or "appOne/App".
//   - `options` the live runtime options; `options.remotes` IS host.options.remotes,
//               each entry carrying the `entry` URL the runtime then fetches.
//   - `origin`  the ModuleFederation instance (unused here).
// We find the remote whose name/alias matches `id` and overwrite its `entry`
// with our override. Remotes with no override are left untouched, so they fall
// through to the baseline registered at bootstrap.
//
// Being an AsyncWaterfallHook, the hook must return the same (mutated) args —
// each plugin in the chain receives the previous plugin's output.
// ---------------------------------------------------------------------------
import type { ModuleFederationRuntimePlugin } from '@module-federation/enhanced/runtime';
import type { RemoteMap } from './mf-remote-overrides';

// A registered manifest remote always has a `name` and an `entry` URL, and may
// carry an `alias`. We access these structurally so we don't depend on the
// runtime's non-exported internal `Options`/`Remote` types.
interface RewritableRemote {
  name?: string;
  alias?: string;
  entry?: string;
}

/** Read the effective remote map; empty if the resolver hasn't run yet. */
function effectiveRemotes(): RemoteMap {
  return (typeof window !== 'undefined' && window.__MF_REMOTES__) || {};
}

/**
 * The requested `id` can be a bare scope ("appOne") or a path ("appOne/App").
 * Map it back to a registered remote by matching its name or alias as a prefix.
 */
function matchRemote(
  remotes: RewritableRemote[],
  id: string,
): RewritableRemote | undefined {
  return remotes.find((remote) => {
    const keys = [remote.name, remote.alias].filter(Boolean) as string[];
    return keys.some((key) => id === key || id.startsWith(`${key}/`));
  });
}

export function remoteOverridePlugin(): ModuleFederationRuntimePlugin {
  return {
    name: 'remote-override-plugin',
    // Async waterfall: return the (possibly mutated) args object.
    beforeRequest(args) {
      const overrides = effectiveRemotes();
      const remotes = (args.options.remotes ?? []) as RewritableRemote[];
      const remote = matchRemote(remotes, args.id);

      if (remote && remote.name && remote.name in overrides) {
        const overrideUrl = overrides[remote.name];
        if (remote.entry !== overrideUrl) {
          // Rewrite in place; the runtime fetches `remote.entry` next.
          remote.entry = overrideUrl;
        }
      }

      return args;
    },
  };
}
