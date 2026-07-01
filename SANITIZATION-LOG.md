# Sanitization Log

This table records every internal concept that was replaced with a generic placeholder during the creation of this reproduction. "Real thing" columns describe the original by shape or role only. No actual internal names, strings, or identifiers appear in this document.

| Category | Real thing (described by shape, not name) | Generic placeholder used |
|---|---|---|
| Host MF name | Internal string identifier used as the MF `name` for the host/shell application | `shell` |
| Remote scope A | Internal string identifier used as the MF scope name for the first remote application | `appOne` |
| Remote scope B | Internal string identifier used as the MF scope name for the second remote application | `appTwo` |
| Remote expose A | Path string used as the MF `exposes` key for the first remote's root component | `./App` |
| Remote expose B | Path string used as the MF `exposes` key for the second remote's root component | `./App` |
| Host package directory name | Internal directory name under `packages/` for the host application | `host` |
| Remote A package directory name | Internal directory name under `packages/` for the first remote application | `app-one` |
| Remote B package directory name | Internal directory name under `packages/` for the second remote application | `app-two` |
| Build tooling wrapper | Proprietary rspack/rsbuild configuration wrapper package that extended the MF plugin with internal conventions; replaced by the upstream `@module-federation/rsbuild-plugin` directly | `@module-federation/rsbuild-plugin` |
| MF runtime library | Internal or vendored variant of the MF enhanced runtime; replaced by the upstream `@module-federation/enhanced` package directly | `@module-federation/enhanced` |
| Registry filename | Internal JSON filename (and path convention) used for the host's remote manifest registry; not `remotes.json` | `remotes.json` (at `packages/host/public/remotes.json`) |
| sessionStorage key | Internal string key used to persist remote URL overrides in `sessionStorage`; a compound, product-prefixed identifier | `"mf-remote-overrides"` |
| Window runtime global | Internal `window.*` property name used to publish the effective remote map at runtime; a prefixed, product-specific identifier | `window.__MF_REMOTES__` |
| Override query param naming convention | Internal query param names were product-scoped identifiers (e.g. prefixed with a product abbreviation); replaced by bare scope names | Query param key = scope name exactly (`appOne`, `appTwo`) |
| TLS and custom hostname dev setup | Internal development required TLS certificates and a custom hostname (non-`localhost`) entry in the hosts file, routed through a local proxy | Plain `http://localhost` with standard ports (3000, 3001, 3002); no TLS, no custom hostname |
| Host dev port | Internal host dev server ran on a non-standard port behind a local TLS proxy | `3000` |
| Remote A dev port | Internal remote A dev server ran on a non-standard port | `3001` |
| Remote B dev port | Internal remote B dev server ran on a non-standard port | `3002` |
| Package manager | Internal projects used Yarn (Classic or Berry depending on repo); all workspace and install commands used `yarn` | `npm` (npm workspaces) |
| Manifest URL path segment | Internal MF manifest files were served under a non-standard path prefix (not the default `mf-manifest.json` at the server root) | `mf-manifest.json` served at the root of each remote's dev server |
| Remote route configuration file | Internal JSON file that mapped scope names to manifest URLs, named with a product/environment suffix | `remotes.json` (generic, no suffix) |
| Environment-scoped route files | Internal remote-route files were split by environment and region (a `.<env>.<region>.` infix in the filename); the routing layer was environment-aware | Single `remotes.json` with no environment split |
| Product-specific UI copy | Internal host rendered product-branded UI text and product-named region labels | "Shell Host" top bar; regions labeled only by role (App One, App Two) |
| Internal npm registry / scope prefixes | Internal packages were scoped under one or more private npm organization prefixes requiring a private registry token | No private scopes; all dependencies are from the public npm registry |
| MF runtime plugin internal name | Internal runtime plugin carried a product-specific `name` string in its plugin descriptor | `"remote-override-plugin"` |
| Override logic module filename | Internal source file implementing the URL merge logic had a product-prefixed filename | `mf-remote-overrides.ts` |
| Runtime plugin module filename | Internal source file implementing the `beforeRequest` hook had a product-prefixed filename | `mf-runtime-plugin.ts` |
| React version | Internal projects used React 17 (the version is the same, but context was product-specific) | React 17.0.2 (unchanged, generic context) |
