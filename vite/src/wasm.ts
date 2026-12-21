// Envoltor per al paquet que genera wasm-pack amb --target web.
import init, { generate_v0, generate_v1, generate_v2, generate_v3 } from "../pkg/password_generator.js";

let ready: Promise<unknown> | null = null;

export function loadWasm(): Promise<unknown> {
  if (!ready) {
    ready = init();
  }
  return ready;
}

export function generateWithProfile(master: string, seed: string, profile: string, length: number): string {
  return generate_v3(master, seed, profile, length);
}

// Versions antigues, congelades per recuperar contrasenyes ja generades.
export function generateLegacy(version: string, master: string, seed: string, length: number): string {
  if (version === "v0") {
    return generate_v0(master, seed, length);
  }
  if (version === "v1") {
    return generate_v1(master, seed, length);
  }
  if (version === "v2") {
    return generate_v2(master, seed, length);
  }
  throw new Error(`versió desconeguda: ${version}`);
}
