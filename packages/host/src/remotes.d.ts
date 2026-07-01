// Type stubs for the federated remotes the shell loads at runtime. The actual
// modules are fetched over the network, so we declare their shapes here to keep
// the host's TypeScript build honest. Each remote exposes a default React
// component under "./App".
declare module 'appOne/App' {
  import type { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}

declare module 'appTwo/App' {
  import type { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}
