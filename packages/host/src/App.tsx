import React, { Suspense } from 'react';
import { loadRemote } from '@module-federation/enhanced/runtime';
import type { RemoteMap } from './mf-remote-overrides';

// Lazy-load each remote's "./App" through the MF runtime. loadRemote routes
// through our beforeRequest hook, so whatever URL is in window.__MF_REMOTES__
// is the one actually fetched. React.lazy needs a default export, which both
// remotes provide.
const AppOne = React.lazy(
  () => loadRemote('appOne/App') as Promise<{ default: React.ComponentType }>,
);
const AppTwo = React.lazy(
  () => loadRemote('appTwo/App') as Promise<{ default: React.ComponentType }>,
);

const styles: Record<string, React.CSSProperties> = {
  bar: {
    background: '#1f2933',
    color: '#fff',
    padding: '12px 16px',
    fontFamily: 'system-ui, sans-serif',
    fontSize: 18,
    fontWeight: 600,
  },
  grid: {
    display: 'flex',
    gap: 16,
    padding: 16,
    flexWrap: 'wrap',
  },
  region: {
    flex: '1 1 320px',
    minHeight: 160,
    border: '2px solid #cbd2d9',
    borderRadius: 8,
    padding: 16,
    fontFamily: 'system-ui, sans-serif',
  },
  regionTitle: {
    margin: '0 0 4px',
    fontSize: 13,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#52606d',
  },
  resolved: {
    margin: '0 0 12px',
    fontSize: 11,
    color: '#7b8794',
    wordBreak: 'break-all',
  },
  fallback: {
    fontSize: 13,
    color: '#7b8794',
  },
  error: {
    fontSize: 13,
    color: '#b91c1c',
    fontWeight: 600,
  },
};

// Per-region error boundary. A remote loaded from a dead/override URL rejects
// its loadRemote() promise, which React surfaces as a render error. Without a
// boundary that error unwinds the whole tree and blanks the page. Isolating it
// here keeps a failing remote contained to its own region so siblings (e.g. the
// other remote) keep rendering — which is also how we observe that a bad
// override URL actually breaks loading instead of silently using the baseline.
class RemoteBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  render(): React.ReactNode {
    if (this.state.failed) {
      return <div style={styles.error}>Failed to load remote.</div>;
    }
    return this.props.children;
  }
}

/** Read which URL a given remote scope actually resolved to, for display. */
function resolvedEntry(scope: string): string {
  const map: RemoteMap =
    (typeof window !== 'undefined' && window.__MF_REMOTES__) || {};
  return map[scope] ?? '(unresolved)';
}

function Region(props: {
  title: string;
  scope: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <section style={styles.region}>
      <h2 style={styles.regionTitle}>{props.title}</h2>
      <p style={styles.resolved}>resolved entry: {resolvedEntry(props.scope)}</p>
      <RemoteBoundary>
        <Suspense fallback={<div style={styles.fallback}>Loading remote…</div>}>
          {props.children}
        </Suspense>
      </RemoteBoundary>
    </section>
  );
}

export function App(): JSX.Element {
  return (
    <div>
      <header style={styles.bar}>Shell Host</header>
      <div style={styles.grid}>
        <Region title="appOne" scope="appOne">
          <AppOne />
        </Region>
        <Region title="appTwo" scope="appTwo">
          <AppTwo />
        </Region>
      </div>
    </div>
  );
}
