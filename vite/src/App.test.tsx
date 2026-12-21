import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { generateLegacy, generateWithProfile, loadWasm } from "./wasm";

vi.mock("./wasm", () => ({
  loadWasm: vi.fn(),
  generateWithProfile: vi.fn(),
  generateLegacy: vi.fn(),
}));

const mockedLoadWasm = vi.mocked(loadWasm);
const mockedGenerateWithProfile = vi.mocked(generateWithProfile);
const mockedGenerateLegacy = vi.mocked(generateLegacy);

let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockedLoadWasm.mockResolvedValue(undefined);
  mockedGenerateWithProfile.mockReset();
  mockedGenerateLegacy.mockReset();
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
});

const GENERATE = "Genera la contrasenya";
const LEGACY_TOGGLE = "Versions antigues (v0, v1, v2)";
const LEGACY_GENERATE = "Genera amb la versió antiga";

const ready = async () => {
  await waitFor(() => expect(screen.getByRole("button", { name: GENERATE })).toHaveProperty("disabled", false));
};

const fillForm = (values: { master?: string; seed?: string; length?: string }) => {
  if (values.master !== undefined) {
    fireEvent.change(screen.getByLabelText(/Contrasenya mestra/), { target: { value: values.master } });
  }
  if (values.seed !== undefined) {
    fireEvent.change(screen.getByLabelText(/Llavor \(per exemple, el nom del lloc\)/), { target: { value: values.seed } });
  }
  if (values.length !== undefined) {
    fireEvent.change(screen.getByLabelText("Llargada"), { target: { value: values.length } });
  }
};

describe("App", () => {
  it("shows the loader and enables the button once the wasm is ready", async () => {
    render(<App />);
    expect(screen.getByText("Carregant el mòdul WebAssembly…")).toBeTruthy();
    expect(screen.getByRole("button", { name: GENERATE })).toHaveProperty("disabled", true);
    await ready();
    expect(screen.queryByText("Carregant el mòdul WebAssembly…")).toBeNull();
  });

  it("shows an error when the wasm cannot be loaded", async () => {
    mockedLoadWasm.mockRejectedValueOnce(new Error("failure"));
    render(<App />);
    expect(await screen.findByText("No s'ha pogut carregar el mòdul WebAssembly.")).toBeTruthy();
    expect(screen.getByRole("button", { name: GENERATE })).toHaveProperty("disabled", true);
  });

  it("requires a master password", async () => {
    render(<App />);
    await ready();
    fillForm({ seed: "github" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));
    expect(screen.getByText("Cal una contrasenya mestra.")).toBeTruthy();
    expect(mockedGenerateWithProfile).not.toHaveBeenCalled();
  });

  it("requires a seed", async () => {
    render(<App />);
    await ready();
    fillForm({ master: "mestra" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));
    expect(screen.getByText("Cal una llavor.")).toBeTruthy();
    expect(mockedGenerateWithProfile).not.toHaveBeenCalled();
  });

  it("rejects lengths that are out of range or not numeric", async () => {
    render(<App />);
    await ready();
    for (const length of ["7", "129", "abc"]) {
      fillForm({ master: "mestra", seed: "github", length });
      fireEvent.click(screen.getByRole("button", { name: GENERATE }));
      expect(screen.getByText("La llargada ha d'estar entre 8 i 128.")).toBeTruthy();
    }
    expect(mockedGenerateWithProfile).not.toHaveBeenCalled();
  });

  it("generates the password with the chosen settings and shows the recipe", async () => {
    mockedGenerateWithProfile.mockResolvedValue("Abc123!@xyz");
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));

    expect(await screen.findByText("Recepta: v3 · web-safe · 11 caràcters")).toBeTruthy();
    expect(mockedGenerateWithProfile).toHaveBeenCalledWith("mestra", "github", "web-safe", 16);
    expect((screen.getByLabelText(/Contrasenya \(web-safe, 11\)/) as HTMLInputElement).value).toBe("Abc123!@xyz");
  });

  it("disables the buttons and shows progress while generating", async () => {
    let finish: (password: string) => void = () => {};
    mockedGenerateWithProfile.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));

    const busyButton = await screen.findByRole("button", { name: "Generant…" });
    expect(busyButton).toHaveProperty("disabled", true);

    finish("Abc123!@xyz");
    expect(await screen.findByRole("button", { name: GENERATE })).toHaveProperty("disabled", false);
  });

  it("shows the wasm error when generation fails", async () => {
    mockedGenerateWithProfile.mockRejectedValue(new Error("unknown profile: x"));
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));
    expect(await screen.findByText("Error: unknown profile: x")).toBeTruthy();
  });

  it("copies the password to the clipboard and confirms it", async () => {
    mockedGenerateWithProfile.mockResolvedValue("Abc123!@xyz");
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));
    fireEvent.click(await screen.findByRole("button", { name: "Copia la contrasenya" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Abc123!@xyz"));
    expect(await screen.findByRole("button", { name: "Copiat!" })).toBeTruthy();
  });

  it("opens the legacy versions and generates one with the default settings", async () => {
    mockedGenerateLegacy.mockResolvedValue("pvgfL5dN1a0123456789");
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: LEGACY_TOGGLE }));
    fillForm({ master: "mestra", seed: "github" });
    fireEvent.click(screen.getByRole("button", { name: LEGACY_GENERATE }));

    expect(await screen.findByText("Recepta: v0 · 20 caràcters")).toBeTruthy();
    expect(mockedGenerateLegacy).toHaveBeenCalledWith("v0", "mestra", "github", 20);
    expect((screen.getByLabelText(/Contrasenya \(v0, 20\)/) as HTMLInputElement).value).toBe("pvgfL5dN1a0123456789");
    expect(screen.queryByText(/només en genera/)).toBeNull();
  });

  it("warns when a legacy version returns fewer characters than requested", async () => {
    mockedGenerateLegacy.mockResolvedValue("x".repeat(29));
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: LEGACY_TOGGLE }));
    fillForm({ master: "mestra", seed: "github" });
    fireEvent.change(screen.getByLabelText(/Llargada \(versió antiga\)/), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: LEGACY_GENERATE }));

    expect(await screen.findByText("Has demanat 40 caràcters, però aquesta versió només en genera 29.")).toBeTruthy();
  });

  it("changes the default length and clears the result when the legacy version changes", async () => {
    mockedGenerateLegacy.mockResolvedValue("pvgfL5dN1a0123456789");
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: LEGACY_TOGGLE }));
    fillForm({ master: "mestra", seed: "github" });
    fireEvent.click(screen.getByRole("button", { name: LEGACY_GENERATE }));
    expect(await screen.findByText("Recepta: v0 · 20 caràcters")).toBeTruthy();

    fireEvent.mouseDown(screen.getByRole("combobox", { name: /Versió antiga/ }));
    fireEvent.click(await screen.findByRole("option", { name: "v2" }));

    expect((screen.getByLabelText(/Llargada \(versió antiga\)/) as HTMLInputElement).value).toBe("25");
    expect(screen.queryByText("Recepta: v0 · 20 caràcters")).toBeNull();
  });

  it("validates the legacy length", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: LEGACY_TOGGLE }));
    fillForm({ master: "mestra", seed: "github" });
    fireEvent.change(screen.getByLabelText(/Llargada \(versió antiga\)/), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: LEGACY_GENERATE }));
    expect(screen.getByText("La llargada ha d'estar entre 2 i 128.")).toBeTruthy();
    expect(mockedGenerateLegacy).not.toHaveBeenCalled();
  });

  it("shows and hides the master password with the eye button", async () => {
    render(<App />);
    await ready();
    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Mostra la contrasenya mestra" }));
    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Amaga la contrasenya mestra" }));
    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).type).toBe("password");
  });

  it("clears every field and the result", async () => {
    mockedGenerateWithProfile.mockResolvedValue("Abc123!@xyz");
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: GENERATE }));
    expect(await screen.findByText("Recepta: v3 · web-safe · 11 caràcters")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Esborra-ho tot" }));

    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/Llavor \(per exemple, el nom del lloc\)/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Llargada") as HTMLInputElement).value).toBe("16");
    expect(screen.queryByText("Recepta: v3 · web-safe · 11 caràcters")).toBeNull();
  });
});
