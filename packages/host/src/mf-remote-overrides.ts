// ---------------------------------------------------------------------------
// Remote-URL override resolver (the heart of this repro).
//
// Goal: decide, at runtime, which URL each remote's manifest should be loaded
// from. Three inputs are layered, lowest priority first:
//
//   1. BASELINE      public/remotes.json  -> the default URL per remote scope.
//   2. sessionStorage  key "mf-remote-overrides" -> overrides that persist
//                      across reloads within the tab.
//   3. URL params    ?appOne=<url>&appTwo=<url> -> highest priority; one-shot
//                      override typed into the address bar.
//
// Precedence: URL param > sessionStorage > baseline. After resolving, the
// merged session map is written back to sessionStorage (so a param "sticks"
// for the rest of the tab session) and the fully-effective map is published on
// window.__MF_REMOTES__ so the runtime plugin and the UI can read it.
//
// Only keys that exist in the baseline are considered. Unknown or malformed
// params are ignored silently — they must never crash the shell.
// ---------------------------------------------------------------------------

/** Map of remote scope name -> manifest URL, e.g. { appOne: "http://..." }. */
export type RemoteMap = Record<string, string>;

/** sessionStorage key holding the persisted override map (JSON). */
const SESSION_KEY = 'mf-remote-overrides';

/** Where the baseline registry lives (served from the host's public/ dir). */
const BASELINE_URL = '/remotes.json';

declare global {
  interface Window {
    /** The effective remote map after baseline + session + URL params merge. */
    __MF_REMOTES__?: RemoteMap;
  }
}

/** A value is a usable override only if it is a non-empty http(s) URL. */
function isValidUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    // Malformed URL -> ignored silently.
    return false;
  }
}

/** Read the persisted override map from sessionStorage. Never throws. */
function readSessionOverrides(): RemoteMap {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    // Keep only well-formed string-URL entries.
    const out: RemoteMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (isValidUrl(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Persist the merged override map. Never throws (storage may be unavailable). */
function writeSessionOverrides(map: RemoteMap): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(map));
  } catch {
    // Ignore: a failed write must not break remote loading.
  }
}

/** Fetch the baseline registry. Returns {} if it can't be read. */
async function fetchBaseline(): Promise<RemoteMap> {
  try {
    const res = await fetch(BASELINE_URL, { cache: 'no-cache' });
    if (!res.ok) return {};
    const data = (await res.json()) as unknown;
    if (!data || typeof data !== 'object') return {};
    const out: RemoteMap = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Resolve the effective remote map and publish it on window.__MF_REMOTES__.
 * Call this once, before registering remotes with the MF runtime.
 */
export async function resolveRemoteOverrides(): Promise<RemoteMap> {
  const baseline = await fetchBaseline();
  const baselineKeys = new Set(Object.keys(baseline));

  // Start from any overrides already persisted this session.
  const sessionOverrides = readSessionOverrides();

  // Layer URL params on top — these win. Only baseline scopes are honored;
  // a param naming an unknown scope, or carrying a bad URL, is ignored.
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of params.entries()) {
    if (!baselineKeys.has(key)) continue; // unknown scope -> ignore
    if (!isValidUrl(value)) continue; // malformed URL -> ignore
    sessionOverrides[key] = value;
  }

  // Persist the merged overrides so a param sticks across reloads in this tab.
  writeSessionOverrides(sessionOverrides);

  // Effective map = baseline with overrides applied (overrides win).
  const effective: RemoteMap = { ...baseline, ...sessionOverrides };

  window.__MF_REMOTES__ = effective;
  return effective;
}
