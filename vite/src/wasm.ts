// Envoltor per al paquet que genera wasm-pack amb --target web.
import init, { generate_v3 } from "../pkg/password_generator.js";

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
