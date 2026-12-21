import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Container,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { generateLegacy, generateWithProfile, loadWasm, type LegacyVersion } from "./wasm";

// User-facing text is in Catalan.
const PROFILES: { id: string; label: string }[] = [
  { id: "web-safe", label: "Segur per a webs (lletres, dígits i símbols segurs)" },
  { id: "alnum", label: "Només lletres i dígits" },
  { id: "printable", label: "ASCII imprimible (sense < > ? cometes ni barra invertida)" },
];

// Defaults of the previous app, and the longest password each legacy version can produce.
const LEGACY_VERSIONS: { id: LegacyVersion; defaultLength: number; maxOutput: number }[] = [
  { id: "v0", defaultLength: 20, maxOutput: 29 },
  { id: "v1", defaultLength: 20, maxOutput: 43 },
  { id: "v2", defaultLength: 25, maxOutput: 43 },
];

const MIN_LENGTH = 8;
const MAX_LENGTH = 128;
const LEGACY_MIN_LENGTH = 2;
const LEGACY_MAX_LENGTH = 128;

function describeError(caught: unknown): string {
  return caught instanceof Error ? `Error: ${caught.message}` : String(caught);
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState("");
  const [busy, setBusy] = useState(false);
  const [master, setMaster] = useState("");
  const [showMaster, setShowMaster] = useState(false);
  const [seed, setSeed] = useState("");
  const [profile, setProfile] = useState("web-safe");
  const [length, setLength] = useState("16");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const [legacyOpen, setLegacyOpen] = useState(false);
  const [legacyVersion, setLegacyVersion] = useState<LegacyVersion>("v0");
  const [legacyLength, setLegacyLength] = useState("20");
  const [legacyPassword, setLegacyPassword] = useState("");
  const [legacyRequested, setLegacyRequested] = useState(0);
  const [legacyError, setLegacyError] = useState("");
  const [legacyCopied, setLegacyCopied] = useState(false);

  useEffect(() => {
    loadWasm()
      .then(() => setReady(true))
      .catch(() => setInitError("No s'ha pogut carregar el mòdul WebAssembly."));
  }, []);

  const generate = async () => {
    setCopied(false);
    const parsed = Number.parseInt(length, 10);
    if (!master) {
      setError("Cal una contrasenya mestra.");
      return;
    }
    if (!seed) {
      setError("Cal una llavor.");
      return;
    }
    if (Number.isNaN(parsed) || parsed < MIN_LENGTH || parsed > MAX_LENGTH) {
      setError(`La llargada ha d'estar entre ${MIN_LENGTH} i ${MAX_LENGTH}.`);
      return;
    }
    setBusy(true);
    try {
      setPassword(await generateWithProfile(master, seed, profile, parsed));
      setError("");
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const legacyInfo = LEGACY_VERSIONS.find((item) => item.id === legacyVersion) ?? LEGACY_VERSIONS[0];

  const changeLegacyVersion = (value: string) => {
    const chosen = LEGACY_VERSIONS.find((item) => item.id === value);
    if (chosen) {
      setLegacyVersion(chosen.id);
      setLegacyLength(String(chosen.defaultLength));
      // A result from another version would be labelled with the wrong recipe.
      setLegacyPassword("");
      setLegacyRequested(0);
      setLegacyCopied(false);
    }
  };

  const generateLegacyPassword = async () => {
    setLegacyCopied(false);
    const parsed = Number.parseInt(legacyLength, 10);
    if (!master) {
      setLegacyError("Cal una contrasenya mestra.");
      return;
    }
    if (!seed) {
      setLegacyError("Cal una llavor.");
      return;
    }
    if (Number.isNaN(parsed) || parsed < LEGACY_MIN_LENGTH || parsed > LEGACY_MAX_LENGTH) {
      setLegacyError(`La llargada ha d'estar entre ${LEGACY_MIN_LENGTH} i ${LEGACY_MAX_LENGTH}.`);
      return;
    }
    setBusy(true);
    try {
      setLegacyPassword(await generateLegacy(legacyVersion, master, seed, parsed));
      setLegacyRequested(parsed);
      setLegacyError("");
    } catch (caught) {
      setLegacyError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const clearAll = () => {
    setMaster("");
    setShowMaster(false);
    setSeed("");
    setProfile("web-safe");
    setLength("16");
    setPassword("");
    setError("");
    setCopied(false);
    setLegacyOpen(false);
    setLegacyVersion("v0");
    setLegacyLength("20");
    setLegacyPassword("");
    setLegacyRequested(0);
    setLegacyError("");
    setLegacyCopied(false);
  };

  const copy = async () => {
    if (!password) {
      return;
    }
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setError("No s'ha pogut copiar al porta-retalls.");
    }
  };

  const copyLegacy = async () => {
    if (!legacyPassword) {
      return;
    }
    try {
      await navigator.clipboard.writeText(legacyPassword);
      setLegacyCopied(true);
    } catch {
      setLegacyError("No s'ha pogut copiar al porta-retalls.");
    }
  };

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Stack spacing={2.5}>
        <Typography variant="h5" component="h1">
          Generador de contrasenyes
        </Typography>

        {initError && <Alert severity="error">{initError}</Alert>}
        {!ready && !initError && <Alert severity="info">Carregant el mòdul WebAssembly…</Alert>}

        <TextField
          id="master-password"
          label="Contrasenya mestra"
          type={showMaster ? "text" : "password"}
          autoComplete="off"
          fullWidth
          required
          value={master}
          onChange={(event) => setMaster(event.target.value)}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={showMaster ? "Amaga la contrasenya mestra" : "Mostra la contrasenya mestra"}
                    onClick={() => setShowMaster(!showMaster)}
                    edge="end"
                  >
                    {showMaster ? <VisibilityOff /> : <Visibility />}
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField
          id="seed"
          label="Llavor (per exemple, el nom del lloc)"
          fullWidth
          required
          value={seed}
          onChange={(event) => setSeed(event.target.value)}
        />
        <TextField
          id="profile"
          label="Perfil de caràcters"
          select
          fullWidth
          value={profile}
          onChange={(event) => setProfile(event.target.value)}
        >
          {PROFILES.map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          id="length"
          label="Llargada"
          type="number"
          fullWidth
          value={length}
          onChange={(event) => setLength(event.target.value)}
          helperText={`De ${MIN_LENGTH} a ${MAX_LENGTH} caràcters`}
          slotProps={{ htmlInput: { min: MIN_LENGTH, max: MAX_LENGTH, inputMode: "numeric" } }}
        />

        <Button variant="contained" size="large" fullWidth disabled={!ready || busy} onClick={generate}>
          {busy ? "Generant…" : "Genera la contrasenya"}
        </Button>
        <Button variant="outlined" fullWidth onClick={clearAll}>
          Esborra-ho tot
        </Button>

        {error && <Alert severity="error">{error}</Alert>}

        {password && (
          <Stack spacing={1}>
            <TextField
              id="password"
              label={`Contrasenya (${profile}, ${password.length})`}
              fullWidth
              value={password}
              slotProps={{ htmlInput: { readOnly: true } }}
              onFocus={(event) => event.target.select()}
            />
            <Button
              variant="outlined"
              startIcon={<ContentCopyIcon />}
              fullWidth
              onClick={copy}
            >
              {copied ? "Copiat!" : "Copia la contrasenya"}
            </Button>
            <Box>
              <Typography variant="body2" color="text.secondary">
                Recepta: v3 · {profile} · {password.length} caràcters
              </Typography>
            </Box>
          </Stack>
        )}

        <Button
          variant="text"
          fullWidth
          aria-expanded={legacyOpen}
          onClick={() => setLegacyOpen(!legacyOpen)}
        >
          {legacyOpen ? "Amaga les versions antigues" : "Versions antigues (v0, v1, v2)"}
        </Button>

        {legacyOpen && (
          <Stack
            spacing={2}
            sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 2 }}
          >
            <Typography variant="body2" color="text.secondary">
              Serveixen per recuperar contrasenyes creades amb l'aplicació antiga.
            </Typography>
            <TextField
              id="legacy-version"
              label="Versió antiga"
              select
              fullWidth
              value={legacyVersion}
              onChange={(event) => changeLegacyVersion(event.target.value)}
            >
              {LEGACY_VERSIONS.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.id}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              id="legacy-length"
              label="Llargada (versió antiga)"
              type="number"
              fullWidth
              value={legacyLength}
              onChange={(event) => setLegacyLength(event.target.value)}
              helperText={`De ${LEGACY_MIN_LENGTH} a ${LEGACY_MAX_LENGTH} caràcters; ${legacyInfo.id} en genera com a màxim ${legacyInfo.maxOutput}`}
              slotProps={{
                htmlInput: { min: LEGACY_MIN_LENGTH, max: LEGACY_MAX_LENGTH, inputMode: "numeric" },
              }}
            />
            <Button
              variant="contained"
              fullWidth
              disabled={!ready || busy}
              onClick={generateLegacyPassword}
            >
              {busy ? "Generant…" : "Genera amb la versió antiga"}
            </Button>

            {legacyError && <Alert severity="error">{legacyError}</Alert>}

            {legacyPassword && legacyPassword.length < legacyRequested && (
              <Alert severity="warning">
                Has demanat {legacyRequested} caràcters, però aquesta versió només en genera {legacyPassword.length}.
              </Alert>
            )}

            {legacyPassword && (
              <Stack spacing={1}>
                <TextField
                  id="legacy-password"
                  label={`Contrasenya (${legacyVersion}, ${legacyPassword.length})`}
                  fullWidth
                  value={legacyPassword}
                  slotProps={{ htmlInput: { readOnly: true } }}
                  onFocus={(event) => event.target.select()}
                />
                <Button
                  variant="outlined"
                  startIcon={<ContentCopyIcon />}
                  fullWidth
                  onClick={copyLegacy}
                >
                  {legacyCopied ? "Copiat!" : "Copia la contrasenya antiga"}
                </Button>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Recepta: {legacyVersion} · {legacyPassword.length} caràcters
                  </Typography>
                </Box>
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </Container>
  );
}
