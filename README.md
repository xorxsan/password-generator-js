# Password Generator in Rust and WebAssembly

A web application that derives a password from a master password and a seed (for example, a site name). It is deterministic: the same inputs always produce the same password, so you only need to remember the master password. The core is written in Rust and compiled to WebAssembly, and the interface uses Vite and React.

Live app: https://xorxsan.github.io/password-generator-js/vite/dist/

## Algorithm v3

- Derivation: PBKDF2-HMAC-SHA256 with 600,000 iterations, expanded with HKDF-SHA256. The salt is `password-generator-js v3:<seed>:<profile>:<length>`.
- The seed, profile and length are all part of the salt, so changing any of them gives an unrelated password. Remember the recipe (version, profile and length) for each site; the app shows it under the result.
- Character profiles:
  - `web-safe`: letters, digits and the symbols `!@#$%^&*()-_=+`.
  - `alnum`: letters and digits only.
  - `printable`: printable ASCII without `< > ? " ' \`.
- Every password contains at least one lowercase letter, one uppercase letter, one digit and one symbol (if the profile has symbols), using unbiased sampling and a deterministic shuffle.
- Valid length: 8 to 128 characters.
- Generation runs in a Web Worker, so the page stays responsive while PBKDF2 runs.

This tool is not a replacement for a password manager: if the master password is weak, the result is weak too.

## Legacy versions

Versions v0, v1 and v2 are kept, frozen, so passwords created with the previous app can still be recovered. They are in the "Versions antigues" section of the app. Their output matches the build published in 2022, which the Rust tests check.

- They hash `<master>:<seed>` once (SHA-1 for v0, SHA-256 for v1 and v2), which is much weaker than v3.
- v0 produces at most 29 characters (the last two are always `1a`), and v1 and v2 at most 43. Longer requests return the maximum, and the app warns about it.

## Development

You need Rust with the `wasm32-unknown-unknown` target, `wasm-pack` and Node.js 26 or later.

```sh
cargo test
cd vite
npm install
npm test
npm run build
```

`npm run dev` inside `vite/` starts the development server. `npm run build` compiles the wasm with `wasm-pack` and writes the app to `vite/dist`, with relative paths.

## Deployment

The CI workflow runs the Rust tests, the web app tests and the build on every push and pull request. On pushes to `main` it also publishes the site to GitHub Pages, so the build output is never committed.

This requires **Settings > Pages > Source: GitHub Actions**. The old addresses (`/webpack/dist/` and `/rollup/dist/`) redirect to the current app.

## Structure

- `src/password_generator.rs`: generators and tests.
- `src/lib.rs`: WebAssembly exports.
- `tests/app.rs`: wasm tests.
- `vite/`: web application (Vite, React and MUI). The generator runs in `vite/src/worker.ts`.
- `site/`: static pages published at the root of the site, including the redirects for the old addresses.
- `.github/workflows/ci.yml`: tests, build and deployment.
