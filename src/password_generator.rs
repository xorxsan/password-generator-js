use regex::Regex;
use sha1::{Digest as Sha1Digest, Sha1};
use sha2::{Digest as Sha256Digest, Sha256};

// v3: derivació amb PBKDF2-HMAC-SHA256 i HKDF-Expand, perfils de caràcters i classes garantides.
pub const V3_MIN_LENGTH: usize = 8;
pub const V3_MAX_LENGTH: usize = 128;
const V3_ITERATIONS: u32 = 600_000;
const V3_SALT_PREFIX: &[u8] = b"password-generator-js v3:";
const V3_INFO: &[u8] = b"password-generator-js v3";

pub struct Generator {
    seed: String,
    master: String,
    length: usize,
}

impl Generator {
    pub fn new(seed: &str, master: &str, length: usize) -> Self {
        Generator {
            seed: String::from(seed),
            master: String::from(master),
            length,
        }
    }

    fn generate_chars() -> Vec<u8> {
        let mut ascii_chars = Vec::new();
        for i in 33..127 as u8 {
            ascii_chars.push(i);
        }

        ascii_chars
    }

    fn generate_allowed_chars_v0() -> Vec<u8> {
        let ascii_chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let ascii_chars = std::str::from_utf8(ascii_chars.as_bytes()).unwrap();

        let re = Regex::new(r#""|'|\\"#).unwrap();
        let chars_as_str: String = re.replace_all(&ascii_chars, "").into();
        chars_as_str.as_bytes().to_vec()
    }

    fn generate_allowed_chars_v1() -> Vec<u8> {
        let ascii_chars = Self::generate_chars();
        let ascii_chars = std::str::from_utf8(&ascii_chars).unwrap();

        let re = Regex::new(r#""|'|\\"#).unwrap();
        let chars_as_str: String = re.replace_all(&ascii_chars, "").into();
        chars_as_str.as_bytes().to_vec()
    }

    fn generate_allowed_chars_v2() -> Vec<u8> {
        let ascii_chars = Self::generate_chars();
        let ascii_chars = std::str::from_utf8(&ascii_chars).unwrap();

        let re = Regex::new(r#"<|>|"|'|\\"#).unwrap();
        let chars_as_str: String = re.replace_all(&ascii_chars, "").into();
        chars_as_str.as_bytes().to_vec()
    }

    fn generate_output(text: &Vec<char>, chars: &[u8]) -> String {
        let mut output: String = String::new();
        for i in (0..text.len()).step_by(3) {
            let mut triplet: u32 = (text[i] as u32) << 16;
            if i + 1 < text.len() {
                triplet |= (text[i + 1] as u32) << 8;
            }

            if i + 2 < text.len() {
                triplet |= text[i + 2] as u32;
            }

            for j in 0..4 {
                if i * 8 + j * 6 <= text.len() * 8 {
                    output.push(chars[((triplet >> 6 * (3 - j)) & 0x3F) as usize] as char);
                }
            }
        }
        output
    }

    pub fn convert_to_modified_base64_v0(&self, input: &str) -> String {
        let chars = Self::generate_allowed_chars_v0();
        let text: Vec<char> = input.chars().collect();
        Self::generate_output(&text, &chars)
    }

    pub fn convert_to_modified_base64_v1(&self, input: &str) -> String {
        let chars = Self::generate_allowed_chars_v1();
        let text: Vec<char> = input.chars().collect();
        Self::generate_output(&text, &chars)
    }

    pub fn convert_to_modified_base64_v2(&self, input: &str) -> String {
        let chars = Self::generate_allowed_chars_v2();
        let text: Vec<char> = input.chars().collect();
        Self::generate_output(&text, &chars)
    }

    pub fn generate_password_v0(&self) -> String {
        let mut total: String = String::new();
        total.push_str(&self.master);
        total.push(':');
        total.push_str(&self.seed);
        let hash = self.process_sha1::<Sha1>(&total);
        let modified_base64: String = self.convert_to_modified_base64_v0(&hash);
        let mut result: String = modified_base64.chars().take(self.length - 2).collect();
        result.push_str("1a");
        return result;
    }

    pub fn generate_password_v1(&self) -> String {
        let mut total: String = String::new();
        total.push_str(&self.master);
        total.push(':');
        total.push_str(&self.seed);
        let hash = self.process::<Sha256>(&total);
        let modified_base64: String = self.convert_to_modified_base64_v1(&hash);
        let result = modified_base64.chars().take(self.length).collect();
        return result;
    }

    pub fn generate_password_v2(&self) -> String {
        let mut total: String = String::new();
        total.push_str(&self.master);
        total.push(':');
        total.push_str(&self.seed);
        let hash = self.process::<Sha256>(&total);
        let modified_base64: String = self.convert_to_modified_base64_v2(&hash);
        let result: String = modified_base64.chars().take(self.length).collect();
        return result;
    }

    pub fn generate_password_v3(&self, profile: &str) -> Result<String, String> {
        self.generate_password_v3_with_iterations(profile, V3_ITERATIONS)
    }

    fn generate_password_v3_with_iterations(&self, profile: &str, iterations: u32) -> Result<String, String> {
        if self.master.is_empty() {
            return Err(String::from("cal una contrasenya mestra"));
        }
        if self.seed.is_empty() {
            return Err(String::from("cal una llavor"));
        }
        if self.length < V3_MIN_LENGTH || self.length > V3_MAX_LENGTH {
            return Err(format!("la llargada ha d'estar entre {} i {}", V3_MIN_LENGTH, V3_MAX_LENGTH));
        }
        let (full, required) = profile_charsets(profile)?;

        let mut salt: Vec<u8> = Vec::new();
        salt.extend_from_slice(V3_SALT_PREFIX);
        salt.extend_from_slice(self.seed.as_bytes());
        salt.push(b':');
        salt.extend_from_slice(profile.as_bytes());
        let prk = pbkdf2_hmac_sha256(self.master.as_bytes(), &salt, iterations);
        let mut stream = HkdfStream::new(prk, V3_INFO);

        let mut chars: Vec<u8> = Vec::with_capacity(self.length);
        for class in &required {
            let index = stream.next_index(class.len());
            chars.push(class[index]);
        }
        while chars.len() < self.length {
            let index = stream.next_index(full.len());
            chars.push(full[index]);
        }
        let mut i = self.length - 1;
        while i > 0 {
            let j = stream.next_index(i + 1);
            chars.swap(i, j);
            i -= 1;
        }
        Ok(String::from_utf8(chars).expect("els caràcters del perfil són ASCII"))
    }

    fn process<D: Sha256Digest + Default>(&self, reader: &str) -> String {
        let mut sh = D::default();
        sh.update(reader.as_bytes());
        let x = sh.finalize();
        let mut result: String = String::new();
        for byte in x {
            result.push(byte as char);
        }
        return result;
    }

    fn process_sha1<D: Sha1Digest + Default>(&self, reader: &str) -> String {
        let mut sh = D::default();
        sh.update(reader.as_bytes());
        let x = sh.finalize();
        let mut result: String = String::new();
        for byte in x {
            result.push(byte as char);
        }
        return result;
    }
}

// HMAC-SHA256 (RFC 2104). El bloc de SHA-256 fa 64 bytes.
fn hmac_sha256(key: &[u8], message: &[u8]) -> [u8; 32] {
    const BLOCK: usize = 64;
    let mut key_block = [0u8; BLOCK];
    if key.len() > BLOCK {
        let digest = Sha256::digest(key);
        key_block[..32].copy_from_slice(&digest);
    } else {
        key_block[..key.len()].copy_from_slice(key);
    }
    let mut inner_pad = [0x36u8; BLOCK];
    let mut outer_pad = [0x5cu8; BLOCK];
    for i in 0..BLOCK {
        inner_pad[i] ^= key_block[i];
        outer_pad[i] ^= key_block[i];
    }
    let mut inner = Sha256::new();
    inner.update(inner_pad);
    inner.update(message);
    let inner_digest = inner.finalize();
    let mut outer = Sha256::new();
    outer.update(outer_pad);
    outer.update(inner_digest);
    let out = outer.finalize();
    let mut result = [0u8; 32];
    result.copy_from_slice(&out);
    result
}

// PBKDF2-HMAC-SHA256 amb un sol bloc (32 bytes de sortida).
fn pbkdf2_hmac_sha256(password: &[u8], salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut salt_block: Vec<u8> = Vec::with_capacity(salt.len() + 4);
    salt_block.extend_from_slice(salt);
    salt_block.extend_from_slice(&1u32.to_be_bytes());
    let mut u = hmac_sha256(password, &salt_block);
    let mut result = u;
    for _ in 1..iterations {
        u = hmac_sha256(password, &u);
        for (acc, byte) in result.iter_mut().zip(u.iter()) {
            *acc ^= *byte;
        }
    }
    result
}

// Flux de bytes determinista amb HKDF-Expand (RFC 5869).
struct HkdfStream {
    prk: [u8; 32],
    info: &'static [u8],
    previous: [u8; 32],
    has_previous: bool,
    counter: u8,
    block: [u8; 32],
    position: usize,
}

impl HkdfStream {
    fn new(prk: [u8; 32], info: &'static [u8]) -> Self {
        HkdfStream {
            prk,
            info,
            previous: [0u8; 32],
            has_previous: false,
            counter: 0,
            block: [0u8; 32],
            position: 32,
        }
    }

    fn refill(&mut self) {
        self.counter = self.counter.wrapping_add(1);
        let mut input: Vec<u8> = Vec::with_capacity(32 + self.info.len() + 1);
        if self.has_previous {
            input.extend_from_slice(&self.previous);
        }
        input.extend_from_slice(self.info);
        input.push(self.counter);
        self.block = hmac_sha256(&self.prk, &input);
        self.previous = self.block;
        self.has_previous = true;
        self.position = 0;
    }

    fn next_byte(&mut self) -> u8 {
        if self.position >= self.block.len() {
            self.refill();
        }
        let byte = self.block[self.position];
        self.position += 1;
        byte
    }

    // Mostreig sense biaix: es descarten els bytes per sobre del llindar del mòdul.
    fn next_index(&mut self, count: usize) -> usize {
        let threshold = 256 - (256 % count);
        loop {
            let byte = self.next_byte() as usize;
            if byte < threshold {
                return byte % count;
            }
        }
    }
}

// Retorna el joc complet i les classes que cada contrasenya ha de contenir.
fn profile_charsets(profile: &str) -> Result<(Vec<u8>, Vec<Vec<u8>>), String> {
    let lower: Vec<u8> = b"abcdefghijklmnopqrstuvwxyz".to_vec();
    let upper: Vec<u8> = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ".to_vec();
    let digits: Vec<u8> = b"0123456789".to_vec();
    match profile {
        "web-safe" => {
            let symbols: Vec<u8> = b"!@#$%^&*()-_=+".to_vec();
            let mut full = Vec::new();
            full.extend_from_slice(&lower);
            full.extend_from_slice(&upper);
            full.extend_from_slice(&digits);
            full.extend_from_slice(&symbols);
            Ok((full, vec![lower, upper, digits, symbols]))
        }
        "alnum" => {
            let mut full = Vec::new();
            full.extend_from_slice(&lower);
            full.extend_from_slice(&upper);
            full.extend_from_slice(&digits);
            Ok((full, vec![lower, upper, digits]))
        }
        "printable" => {
            let mut full = Vec::new();
            for byte in 33u8..=126 {
                if matches!(byte, b'<' | b'>' | b'?' | b'"' | b'\'' | b'\\') {
                    continue;
                }
                full.push(byte);
            }
            let symbols: Vec<u8> = full.iter().copied().filter(|byte| !byte.is_ascii_alphanumeric()).collect();
            Ok((full, vec![lower, upper, digits, symbols]))
        }
        other => Err(format!("perfil desconegut: {}", other)),
    }
}

#[cfg(test)]
mod tests {
    use crate::password_generator;

    #[test]

    fn it_converts_a_string_into_modified_base64() {
        let generator = password_generator::Generator::new("", "", 10);
        let res = generator.convert_to_modified_base64_v1("hola");

        assert_eq!(res, "=)aO;3");
    }

    #[test]
    fn generates_password_from_seed_v0() {
        let generator = password_generator::Generator::new("seed", "master", 10);
        let res = generator.generate_password_v0();

        assert_eq!(res, "pvgfL5dN1a");
    }

    #[test]
    fn generates_password_from_seed_v1() {
        let generator = password_generator::Generator::new("seed", "master", 20);
        let res = generator.generate_password_v1();

        assert_eq!(res, "`ULDQUc#GF>PB4HC>JV<");
    }

    #[test]
    fn generates_password_from_seed_v2() {
        let generator = password_generator::Generator::new("seed", "master", 25);
        let res = generator.generate_password_v2();

        assert_eq!(res, "bWNFSWe#IH@RD4JE@LX=6#O(X");
    }

    fn to_hex(bytes: &[u8]) -> String {
        bytes.iter().map(|byte| format!("{:02x}", byte)).collect()
    }

    #[test]
    fn hmac_sha256_segueix_el_vector_de_prova() {
        let result = password_generator::hmac_sha256(b"key", b"The quick brown fox jumps over the lazy dog");
        assert_eq!(to_hex(&result), "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
    }

    #[test]
    fn pbkdf2_hmac_sha256_segueix_el_vector_de_prova() {
        let result = password_generator::pbkdf2_hmac_sha256(b"password", b"salt", 1);
        assert_eq!(to_hex(&result), "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b");
    }

    #[test]
    fn genera_la_contrasenya_v3_amb_vector_fix() {
        let generator = password_generator::Generator::new("seed", "master", 16);
        assert_eq!(generator.generate_password_v3("web-safe").unwrap(), "tkyS4qYRWc^NE(pc");

        let generator = password_generator::Generator::new("seed", "master", 8);
        assert_eq!(generator.generate_password_v3("alnum").unwrap(), "SNqv3q7l");

        let generator = password_generator::Generator::new("seed", "master", 20);
        assert_eq!(generator.generate_password_v3("printable").unwrap(), "c0O9U!Sd{z{OZ7[*XQ3!");

        let generator = password_generator::Generator::new("github", "other", 32);
        assert_eq!(
            generator.generate_password_v3("web-safe").unwrap(),
            "+*gFb^GyTRez^Au9xmG=gNY+2vP+jpQQ"
        );
    }

    #[test]
    fn la_contrasenya_v3_es_determinista() {
        let first = password_generator::Generator::new("seed", "master", 24)
            .generate_password_v3_with_iterations("web-safe", 10)
            .unwrap();
        let second = password_generator::Generator::new("seed", "master", 24)
            .generate_password_v3_with_iterations("web-safe", 10)
            .unwrap();
        let other = password_generator::Generator::new("altra", "master", 24)
            .generate_password_v3_with_iterations("web-safe", 10)
            .unwrap();
        assert_eq!(first, second);
        assert_ne!(first, other);
    }

    #[test]
    fn la_contrasenya_v3_compleix_les_classes_de_tots_els_perfils() {
        let profiles = ["web-safe", "alnum", "printable"];
        let lengths = [8usize, 9, 12, 16, 20, 32];
        for profile in profiles {
            let (full, _) = password_generator::profile_charsets(profile).unwrap();
            for length in lengths {
                let result = password_generator::Generator::new("seed", "master", length)
                    .generate_password_v3_with_iterations(profile, 10)
                    .unwrap();
                assert_eq!(result.chars().count(), length);
                assert!(result.bytes().all(|byte| full.contains(&byte)), "{} {}", profile, result);
                assert!(result.bytes().any(|byte| byte.is_ascii_lowercase()), "{} {}", profile, result);
                assert!(result.bytes().any(|byte| byte.is_ascii_uppercase()), "{} {}", profile, result);
                assert!(result.bytes().any(|byte| byte.is_ascii_digit()), "{} {}", profile, result);
                if profile != "alnum" {
                    assert!(result.bytes().any(|byte| !byte.is_ascii_alphanumeric()), "{} {}", profile, result);
                }
                if profile == "printable" {
                    let excluded = ['<', '>', '?', '"', '\'', '\\'];
                    assert!(!result.chars().any(|ch| excluded.contains(&ch)), "{} {}", profile, result);
                }
            }
        }
    }

    #[test]
    fn la_contrasenya_v3_rebutja_entrades_no_valides() {
        let empty_master = password_generator::Generator::new("seed", "", 16);
        assert!(empty_master.generate_password_v3("web-safe").is_err());

        let empty_seed = password_generator::Generator::new("", "master", 16);
        assert!(empty_seed.generate_password_v3("web-safe").is_err());

        let short = password_generator::Generator::new("seed", "master", 7);
        assert!(short.generate_password_v3("web-safe").is_err());

        let long = password_generator::Generator::new("seed", "master", 129);
        assert!(long.generate_password_v3("web-safe").is_err());

        let generator = password_generator::Generator::new("seed", "master", 16);
        assert!(generator.generate_password_v3("desconegut").is_err());
    }
}
