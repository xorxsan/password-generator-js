// Runs the wasm generator off the main thread: v3 takes hundreds of milliseconds and would freeze the page.
import init, { generate_v0, generate_v1, generate_v2, generate_v3 } from "../pkg/password_generator.js";
import { handleRequest, type WorkerRequest, type WorkerResponse } from "./protocol";

const ready = init();

const generators = { v3: generate_v3, v0: generate_v0, v1: generate_v1, v2: generate_v2 };

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  let response: WorkerResponse;
  try {
    await ready;
    response = handleRequest(request, generators);
  } catch (error) {
    response = { id: request.id, ok: false, error: `could not load the WebAssembly module: ${String(error)}` };
  }
  self.postMessage(response);
};
