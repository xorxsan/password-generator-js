// Messages exchanged between the page and the generator worker.

export type LegacyVersion = "v0" | "v1" | "v2";

export type GenerateRequest =
  | { kind: "init" }
  | { kind: "v3"; master: string; seed: string; profile: string; length: number }
  | { kind: "legacy"; version: LegacyVersion; master: string; seed: string; length: number };

export type WorkerRequest = GenerateRequest & { id: number };

export type WorkerResponse = { id: number; ok: true; password: string } | { id: number; ok: false; error: string };

export interface Generators {
  v3(master: string, seed: string, profile: string, length: number): string;
  v0(master: string, seed: string, length: number): string;
  v1(master: string, seed: string, length: number): string;
  v2(master: string, seed: string, length: number): string;
}

// Errors thrown by wasm-bindgen are plain strings, not Error objects.
function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function handleRequest(request: WorkerRequest, generators: Generators): WorkerResponse {
  try {
    switch (request.kind) {
      case "init":
        return { id: request.id, ok: true, password: "" };
      case "v3":
        return {
          id: request.id,
          ok: true,
          password: generators.v3(request.master, request.seed, request.profile, request.length),
        };
      case "legacy":
        return {
          id: request.id,
          ok: true,
          password: generators[request.version](request.master, request.seed, request.length),
        };
    }
  } catch (error) {
    return { id: request.id, ok: false, error: describe(error) };
  }
}
