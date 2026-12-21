import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkerRequest, WorkerResponse } from "./protocol";

// A fake worker that answers requests asynchronously, like the real one.
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: (() => void) | null = null;
  requests: WorkerRequest[] = [];
  respond: (request: WorkerRequest) => WorkerResponse = (request) => ({ id: request.id, ok: true, password: `${request.kind}-ok` });

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(request: WorkerRequest) {
    this.requests.push(request);
    const response = this.respond(request);
    queueMicrotask(() => this.onmessage?.({ data: response } as MessageEvent<WorkerResponse>));
  }
}

beforeEach(() => {
  FakeWorker.instances = [];
  vi.resetModules();
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("wasm client", () => {
  it("creates a single worker and loads the module once", async () => {
    const client = await import("./wasm");
    await Promise.all([client.loadWasm(), client.loadWasm()]);
    expect(FakeWorker.instances).toHaveLength(1);
    expect(FakeWorker.instances[0].requests.filter((request) => request.kind === "init")).toHaveLength(1);
  });

  it("sends v3 and legacy requests and resolves with the password", async () => {
    const client = await import("./wasm");
    await expect(client.generateWithProfile("m", "s", "web-safe", 16)).resolves.toBe("v3-ok");
    await expect(client.generateLegacy("v1", "m", "s", 20)).resolves.toBe("legacy-ok");
    const [v3, legacy] = FakeWorker.instances[0].requests;
    expect(v3).toMatchObject({ kind: "v3", master: "m", seed: "s", profile: "web-safe", length: 16 });
    expect(legacy).toMatchObject({ kind: "legacy", version: "v1", master: "m", seed: "s", length: 20 });
    expect(v3.id).not.toBe(legacy.id);
  });

  it("rejects with the worker error", async () => {
    const client = await import("./wasm");
    await client.loadWasm();
    FakeWorker.instances[0].respond = (request) => ({ id: request.id, ok: false, error: "unknown profile: x" });
    await expect(client.generateWithProfile("m", "s", "x", 16)).rejects.toThrow("unknown profile: x");
  });

  it("matches concurrent responses to their requests", async () => {
    const client = await import("./wasm");
    await client.loadWasm();
    const worker = FakeWorker.instances[0];
    worker.respond = (request) => ({ id: request.id, ok: true, password: `password-${request.id}` });
    const [first, second] = await Promise.all([
      client.generateLegacy("v0", "m", "s", 20),
      client.generateLegacy("v2", "m", "s", 25),
    ]);
    expect(first).toBe(`password-${worker.requests[1].id}`);
    expect(second).toBe(`password-${worker.requests[2].id}`);
  });

  it("rejects pending requests when the worker crashes", async () => {
    const client = await import("./wasm");
    await client.loadWasm();
    const worker = FakeWorker.instances[0];
    worker.respond = () => ({ id: -1, ok: true, password: "" });
    const pending = client.generateWithProfile("m", "s", "web-safe", 16);
    worker.onerror?.();
    await expect(pending).rejects.toThrow("the generator worker failed");
  });
});
