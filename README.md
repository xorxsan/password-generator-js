# Password Generator in Rust and WebAssembly

A web application that derives a password from a master password and a seed (for example, a site name). It is deterministic: the same pair always produces the same password. The core is written in Rust and compiled to WebAssembly, and the interface uses Vite and React.

Live app: https://xorxsan.github.io/password-generator-js/vite/dist/ (published from `main` after this branch is merged).

## Algorithm v3

- Derivation: PBKDF2-HMAC-SHA256 with 600,000 iterations and salt `password-generator-js v3:<seed>:<profile>`, expanded with HKDF-SHA256.
- Character profiles:
  - `web-safe`: letters, digits and the symbols `!@#$%^&*()-_=+`.
  - `alnum`: letters and digits only.
  - `printable`: printable ASCII without `< > ? " ' \`.
- Every password contains at least one lowercase letter, one uppercase letter, one digit and one symbol (if the profile has one), using unbiased sampling and a deterministic shuffle.
- Valid length: 8 to 128 characters.
- The length and profile are part of the derivation. Remember the recipe (version, profile and length) for each site. Versions v0, v1 and v2 are kept frozen for compatibility.

This tool is not a replacement for a password manager: if the master password is weak, the result is weak too.

## Development

You need Rust, `wasm-pack` and Node.js 26 or later.

```sh
cargo test
cd vite
npm install
npm run build
```

`npm run dev` inside `vite/` starts the development server. The build goes to `vite/dist` with relative paths, so it can be published under any subdirectory, including GitHub Pages.

## Structure

- `src/password_generator.rs`: generator and tests.
- `src/lib.rs`: WebAssembly exports.
- `tests/app.rs`: wasm tests.
- `vite/`: web application (Vite, React and MUI).
- `.github/workflows/ci.yml`: runs the Rust tests and the Vite build on pushes and pull requests.
