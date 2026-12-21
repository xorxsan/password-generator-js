// Client for the generator worker. Every call returns a promise, so the page stays responsive.
import type { GenerateRequest, LegacyVersion, WorkerResponse } from "./protocol";

export type { LegacyVersion } from "./protocol";

type Pending = { resolve: (password: string) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let ready: Promise<void> | null = null;

function rejectAll(error: Error) {
  for (const entry of pending.values()) {
    entry.reject(error);
  }
  pending.clear();
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const entry = pending.get(response.id);
      if (!entry) {
        return;
      }
      pending.delete(response.id);
      if (response.ok) {
        entry.resolve(response.password);
      } else {
        entry.reject(new Error(response.error));
      }
    };
    worker.onerror = () => rejectAll(new Error("the generator worker failed"));
  }
  return worker;
}

function send(request: GenerateRequest): Promise<string> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ ...request, id });
  });
}

export function loadWasm(): Promise<void> {
  if (!ready) {
    ready = send({ kind: "init" }).then(() => undefined);
  }
  return ready;
}

export function generateWithProfile(master: string, seed: string, profile: string, length: number): Promise<string> {
  return send({ kind: "v3", master, seed, profile, length });
}

// Legacy versions, frozen to recover passwords created with the previous app.
export function generateLegacy(version: LegacyVersion, master: string, seed: string, length: number): Promise<string> {
  return send({ kind: "legacy", version, master, seed, length });
}
