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

const ready = async () => {
  await waitFor(() => expect(screen.getByRole("button", { name: "Genera la contrasenya" })).toHaveProperty("disabled", false));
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
  it("mostra el carregador i activa el botó quan el wasm està llest", async () => {
    render(<App />);
    expect(screen.getByText("Carregant el mòdul WebAssembly…")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Genera la contrasenya" })).toHaveProperty("disabled", true);
    await ready();
    expect(screen.queryByText("Carregant el mòdul WebAssembly…")).toBeNull();
  });

  it("mostra un error si el wasm no es pot carregar", async () => {
    mockedLoadWasm.mockRejectedValueOnce(new Error("fallada"));
    render(<App />);
    expect(await screen.findByText("No s'ha pogut carregar el mòdul WebAssembly.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Genera la contrasenya" })).toHaveProperty("disabled", true);
  });

  it("demana la contrasenya mestra", async () => {
    render(<App />);
    await ready();
    fillForm({ seed: "github" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("Cal una contrasenya mestra.")).toBeTruthy();
    expect(mockedGenerateWithProfile).not.toHaveBeenCalled();
  });

  it("demana la llavor", async () => {
    render(<App />);
    await ready();
    fillForm({ master: "mestra" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("Cal una llavor.")).toBeTruthy();
    expect(mockedGenerateWithProfile).not.toHaveBeenCalled();
  });

  it("rebutja llargades fora de rang o no numèriques", async () => {
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "7" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("La llargada ha d'estar entre 8 i 128.")).toBeTruthy();

    fillForm({ length: "129" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("La llargada ha d'estar entre 8 i 128.")).toBeTruthy();

    fillForm({ length: "abc" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("La llargada ha d'estar entre 8 i 128.")).toBeTruthy();
    expect(mockedGenerateWithProfile).not.toHaveBeenCalled();
  });

  it("genera la contrasenya amb la configuració triada i mostra la recepta", async () => {
    mockedGenerateWithProfile.mockReturnValue("Abc123!@xyz");
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));

    expect(mockedGenerateWithProfile).toHaveBeenCalledWith("mestra", "github", "web-safe", 16);
    expect(screen.getByText("Recepta: v3 · web-safe · 11 caràcters")).toBeTruthy();
    expect((screen.getByLabelText(/Contrasenya \(web-safe, 11\)/) as HTMLInputElement).value).toBe("Abc123!@xyz");
  });

  it("mostra l'error del wasm si la generació falla", async () => {
    mockedGenerateWithProfile.mockImplementation(() => {
      throw new Error("perfil desconegut");
    });
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("Error: perfil desconegut")).toBeTruthy();
  });

  it("copia la contrasenya al porta-retalls i ho confirma", async () => {
    mockedGenerateWithProfile.mockReturnValue("Abc123!@xyz");
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    fireEvent.click(screen.getByRole("button", { name: "Copia la contrasenya" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Abc123!@xyz"));
    expect(await screen.findByRole("button", { name: "Copiat!" })).toBeTruthy();
  });

  it("obre les versions antigues i en genera una amb la configuració per defecte", async () => {
    mockedGenerateLegacy.mockReturnValue("pvgfL5dN1a0123456789");
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Versions antigues (v0, v1, v2)" }));
    fillForm({ master: "mestra", seed: "github" });
    fireEvent.click(screen.getByRole("button", { name: "Genera amb la versió antiga" }));

    expect(mockedGenerateLegacy).toHaveBeenCalledWith("v0", "mestra", "github", 20);
    expect(screen.getByText("Recepta: v0 · 20 caràcters")).toBeTruthy();
    expect((screen.getByLabelText(/Contrasenya \(v0, 20\)/) as HTMLInputElement).value).toBe(
      "pvgfL5dN1a0123456789"
    );
  });

  it("canvia la llargada per defecte segons la versió antiga", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Versions antigues (v0, v1, v2)" }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: /Versió antiga/ }));
    fireEvent.click(await screen.findByRole("option", { name: "v2" }));
    expect((screen.getByLabelText(/Llargada \(versió antiga\)/) as HTMLInputElement).value).toBe("25");
  });

  it("valida la llargada de les versions antigues", async () => {
    render(<App />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Versions antigues (v0, v1, v2)" }));
    fillForm({ master: "mestra", seed: "github" });
    fireEvent.change(screen.getByLabelText(/Llargada \(versió antiga\)/), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Genera amb la versió antiga" }));
    expect(screen.getByText("La llargada ha d'estar entre 2 i 128.")).toBeTruthy();
    expect(mockedGenerateLegacy).not.toHaveBeenCalled();
  });

  it("mostra i amaga la contrasenya mestra amb l'ull", async () => {
    render(<App />);
    await ready();
    const camp = screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement;
    expect(camp.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Mostra la contrasenya mestra" }));
    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Amaga la contrasenya mestra" }));
    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).type).toBe("password");
  });

  it("esborra-ho tot neteja els camps i el resultat", async () => {
    mockedGenerateWithProfile.mockReturnValue("Abc123!@xyz");
    render(<App />);
    await ready();
    fillForm({ master: "mestra", seed: "github", length: "16" });
    fireEvent.click(screen.getByRole("button", { name: "Genera la contrasenya" }));
    expect(screen.getByText("Recepta: v3 · web-safe · 11 caràcters")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Esborra-ho tot" }));

    expect((screen.getByLabelText(/Contrasenya mestra/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/Llavor \(per exemple, el nom del lloc\)/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Llargada") as HTMLInputElement).value).toBe("16");
    expect(screen.queryByText("Recepta: v3 · web-safe · 11 caràcters")).toBeNull();
  });
});
