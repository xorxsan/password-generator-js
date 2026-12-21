import { describe, expect, it, vi } from "vitest";
import { handleRequest, type Generators } from "./protocol";

const generators = (): Generators => ({
  v3: vi.fn(() => "v3-password"),
  v0: vi.fn(() => "v0-password"),
  v1: vi.fn(() => "v1-password"),
  v2: vi.fn(() => "v2-password"),
});

describe("handleRequest", () => {
  it("answers the init request", () => {
    expect(handleRequest({ id: 1, kind: "init" }, generators())).toEqual({ id: 1, ok: true, password: "" });
  });

  it("calls v3 with the request arguments", () => {
    const api = generators();
    const response = handleRequest({ id: 2, kind: "v3", master: "m", seed: "s", profile: "alnum", length: 12 }, api);
    expect(response).toEqual({ id: 2, ok: true, password: "v3-password" });
    expect(api.v3).toHaveBeenCalledWith("m", "s", "alnum", 12);
  });

  it("routes each legacy version to its generator", () => {
    const api = generators();
    for (const version of ["v0", "v1", "v2"] as const) {
      const response = handleRequest({ id: 3, kind: "legacy", version, master: "m", seed: "s", length: 20 }, api);
      expect(response).toEqual({ id: 3, ok: true, password: `${version}-password` });
      expect(api[version]).toHaveBeenCalledWith("m", "s", 20);
    }
  });

  it("returns string errors thrown by wasm-bindgen", () => {
    const api = generators();
    api.v3 = () => {
      throw "the length must be between 8 and 128";
    };
    const response = handleRequest({ id: 4, kind: "v3", master: "m", seed: "s", profile: "alnum", length: 2 }, api);
    expect(response).toEqual({ id: 4, ok: false, error: "the length must be between 8 and 128" });
  });

  it("returns the message of Error objects", () => {
    const api = generators();
    api.v0 = () => {
      throw new Error("boom");
    };
    const response = handleRequest({ id: 5, kind: "legacy", version: "v0", master: "m", seed: "s", length: 20 }, api);
    expect(response).toEqual({ id: 5, ok: false, error: "boom" });
  });
});
