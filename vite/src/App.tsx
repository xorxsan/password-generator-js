import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Container,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { generateWithProfile, loadWasm } from "./wasm";

const PROFILES: { id: string; label: string }[] = [
  { id: "web-safe", label: "Segur per a webs (lletres, dígits i símbols segurs)" },
  { id: "alnum", label: "Només lletres i dígits" },
  { id: "printable", label: "ASCII imprimible (sense < > ? cometes ni barra invertida)" },
];

const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

export default function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState("");
  const [master, setMaster] = useState("");
  const [seed, setSeed] = useState("");
  const [profile, setProfile] = useState("web-safe");
  const [length, setLength] = useState("16");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadWasm()
      .then(() => setReady(true))
      .catch(() => setInitError("No s'ha pogut carregar el mòdul WebAssembly."));
  }, []);

  const generate = () => {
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
    try {
      setPassword(generateWithProfile(master, seed, profile, parsed));
      setError("");
    } catch (caught) {
      setError(String(caught));
    }
  };

  const clearAll = () => {
    setMaster("");
    setSeed("");
    setProfile("web-safe");
    setLength("16");
    setPassword("");
    setError("");
    setCopied(false);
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
          type="password"
          autoComplete="off"
          fullWidth
          required
          value={master}
          onChange={(event) => setMaster(event.target.value)}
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

        <Button variant="contained" size="large" fullWidth disabled={!ready} onClick={generate}>
          Genera la contrasenya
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
      </Stack>
    </Container>
  );
}
