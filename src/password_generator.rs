use hkdf::Hkdf;
use sha1::{Digest, Sha1};
use sha2::Sha256;

// v3: PBKDF2-HMAC-SHA256 and HKDF-SHA256, character profiles and guaranteed character classes.
pub const V3_MIN_LENGTH: usize = 8;
pub const V3_MAX_LENGTH: usize = 128;
const V3_ITERATIONS: u32 = 600_000;
const V3_SALT_PREFIX: &[u8] = b"password-generator-js v3:";
const V3_INFO: &[u8] = b"password-generator-js v3";
// HKDF-SHA256 can expand to at most 255 blocks of 32 bytes.
const V3_STREAM_LENGTH: usize = 255 * 32;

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

    // Legacy versions v0, v1 and v2. Their output is frozen: it must match the build published in 2022.

    fn printable_ascii() -> Vec<u8> {
        (33u8..127).collect()
    }

    fn without(chars: &[u8], removed: &[u8]) -> Vec<u8> {
        chars.iter().copied().filter(|byte| !removed.contains(byte)).collect()
    }

    fn legacy_alphabet_v0() -> Vec<u8> {
        Self::without(b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", b"\"'\\")
    }

    fn legacy_alphabet_v1() -> Vec<u8> {
        Self::without(&Self::printable_ascii(), b"\"'\\")
    }

    fn legacy_alphabet_v2() -> Vec<u8> {
        Self::without(&Self::printable_ascii(), b"<>\"'\\")
    }

    // Base64-like encoding of the legacy versions. Only the first 64 characters of the alphabet are reachable,
    // and the end condition is not standard base64; both are kept on purpose for compatibility.
    fn legacy_encode(input: &[u8], alphabet: &[u8]) -> String {
        let mut output = String::new();
        for i in (0..input.len()).step_by(3) {
            let mut triplet: u32 = (input[i] as u32) << 16;
            if i + 1 < input.len() {
                triplet |= (input[i + 1] as u32) << 8;
            }
            if i + 2 < input.len() {
                triplet |= input[i + 2] as u32;
            }
            for j in 0..4 {
                if i * 8 + j * 6 <= input.len() * 8 {
                    output.push(alphabet[((triplet >> (6 * (3 - j))) & 0x3F) as usize] as char);
                }
            }
        }
        output
    }

    fn legacy_input(&self) -> String {
        format!("{}:{}", self.master, self.seed)
    }

    pub fn generate_password_v0(&self) -> String {
        let hash = Sha1::digest(self.legacy_input().as_bytes());
        let encoded = Self::legacy_encode(&hash, &Self::legacy_alphabet_v0());
        // The 2022 build subtracted without overflow checks, so lengths 0 and 1 wrap and keep the whole string.
        let mut result: String = encoded.chars().take(self.length.wrapping_sub(2)).collect();
        result.push_str("1a");
        result
    }

    pub fn generate_password_v1(&self) -> String {
        let hash = Sha256::digest(self.legacy_input().as_bytes());
        Self::legacy_encode(&hash, &Self::legacy_alphabet_v1()).chars().take(self.length).collect()
    }

    pub fn generate_password_v2(&self) -> String {
        let hash = Sha256::digest(self.legacy_input().as_bytes());
        Self::legacy_encode(&hash, &Self::legacy_alphabet_v2()).chars().take(self.length).collect()
    }

    pub fn generate_password_v3(&self, profile: &str) -> Result<String, String> {
        self.generate_password_v3_with_iterations(profile, V3_ITERATIONS)
    }

    fn generate_password_v3_with_iterations(&self, profile: &str, iterations: u32) -> Result<String, String> {
        if self.master.is_empty() {
            return Err(String::from("a master password is required"));
        }
        if self.seed.is_empty() {
            return Err(String::from("a seed is required"));
        }
        if self.length < V3_MIN_LENGTH || self.length > V3_MAX_LENGTH {
            return Err(format!("the length must be between {} and {}", V3_MIN_LENGTH, V3_MAX_LENGTH));
        }
        let (full, required) = profile_charsets(profile)?;

        // The seed, profile and length are all part of the salt, so each recipe gets an independent stream.
        let salt = [
            V3_SALT_PREFIX,
            self.seed.as_bytes(),
            b":",
            profile.as_bytes(),
            b":",
            self.length.to_string().as_bytes(),
        ]
        .concat();
        let mut prk = [0u8; 32];
        pbkdf2::pbkdf2_hmac::<Sha256>(self.master.as_bytes(), &salt, iterations, &mut prk);
        let hkdf = Hkdf::<Sha256>::from_prk(&prk).map_err(|_| String::from("invalid key material"))?;
        let mut okm = vec![0u8; V3_STREAM_LENGTH];
        hkdf.expand(V3_INFO, &mut okm).map_err(|_| String::from("key expansion failed"))?;
        let mut stream = ByteStream::new(&okm);

        let mut chars: Vec<u8> = Vec::with_capacity(self.length);
        for class in &required {
            chars.push(class[stream.next_index(class.len())?]);
        }
        while chars.len() < self.length {
            chars.push(full[stream.next_index(full.len())?]);
        }
        // Deterministic Fisher-Yates shuffle, so the required characters can land anywhere.
        for i in (1..self.length).rev() {
            let j = stream.next_index(i + 1)?;
            chars.swap(i, j);
        }
        Ok(String::from_utf8(chars).expect("profile characters are ASCII"))
    }
}

// Reads indices from the expanded key material without modulo bias.
struct ByteStream<'a> {
    bytes: &'a [u8],
    position: usize,
}

impl<'a> ByteStream<'a> {
    fn new(bytes: &'a [u8]) -> Self {
        ByteStream { bytes, position: 0 }
    }

    // Rejection sampling: bytes at or above the largest multiple of `count` are skipped.
    fn next_index(&mut self, count: usize) -> Result<usize, String> {
        let threshold = 256 - (256 % count);
        while self.position < self.bytes.len() {
            let byte = self.bytes[self.position] as usize;
            self.position += 1;
            if byte < threshold {
                return Ok(byte % count);
            }
        }
        Err(String::from("ran out of key material"))
    }
}

// Returns the full character set and the classes every password must contain.
fn profile_charsets(profile: &str) -> Result<(Vec<u8>, Vec<Vec<u8>>), String> {
    let lower = b"abcdefghijklmnopqrstuvwxyz".to_vec();
    let upper = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ".to_vec();
    let digits = b"0123456789".to_vec();
    match profile {
        "web-safe" => {
            let symbols = b"!@#$%^&*()-_=+".to_vec();
            let full = [lower.as_slice(), &upper, &digits, &symbols].concat();
            Ok((full, vec![lower, upper, digits, symbols]))
        }
        "alnum" => {
            let full = [lower.as_slice(), &upper, &digits].concat();
            Ok((full, vec![lower, upper, digits]))
        }
        "printable" => {
            let full: Vec<u8> = (33u8..=126)
                .filter(|byte| !matches!(byte, b'<' | b'>' | b'?' | b'"' | b'\'' | b'\\'))
                .collect();
            let symbols: Vec<u8> = full.iter().copied().filter(|byte| !byte.is_ascii_alphanumeric()).collect();
            Ok((full, vec![lower, upper, digits, symbols]))
        }
        other => Err(format!("unknown profile: {}", other)),
    }
}

#[cfg(test)]
mod tests {
    use crate::password_generator::{profile_charsets, Generator};

    #[test]
    fn encodes_a_string_with_the_legacy_encoding() {
        let res = Generator::legacy_encode(b"hola", &Generator::legacy_alphabet_v1());
        assert_eq!(res, "=)aO;3");
    }

    #[test]
    fn generates_the_v0_password_from_a_seed() {
        assert_eq!(Generator::new("seed", "master", 10).generate_password_v0(), "pvgfL5dN1a");
    }

    #[test]
    fn generates_the_v1_password_from_a_seed() {
        assert_eq!(Generator::new("seed", "master", 20).generate_password_v1(), "`ULDQUc#GF>PB4HC>JV<");
    }

    #[test]
    fn generates_the_v2_password_from_a_seed() {
        assert_eq!(Generator::new("seed", "master", 25).generate_password_v2(), "bWNFSWe#IH@RD4JE@LX=6#O(X");
    }

    // Outputs recorded from the wasm build published in 2022, including the length edge cases.
    #[test]
    fn legacy_outputs_match_the_2022_build() {
        let cases: [(&str, &str, usize, &str, &str, &str); 9] = [
            ("foo", "bar", 20, "VNy+Z9IdXrOUk9Rtia1a", "LY9KRMM@8DX/:._5J;a1", "N[9MTOOB8FZ/:.a5L;c1"),
            ("FOO", "bar", 20, "VjjKXt7MpTZWkezBlv1a", "[XbF;%&<B>F>]&9C)K_>", "^ZdH;%&=D@H@_&9E)Ma@"),
            ("foo", "bar", 0, "VNy+Z9IdXrOUk9Rtia4fQS071t41a", "", ""),
            ("foo", "bar", 1, "VNy+Z9IdXrOUk9Rtia4fQS071t41a", "L", "N"),
            (
                "foo",
                "bar",
                50,
                "VNy+Z9IdXrOUk9Rtia4fQS071t41a",
                "LY9KRMM@8DX/:._5J;a1/+?$HcZ^J.B9^;5-HB_,b6?",
                "N[9MTOOB8FZ/:.a5L;c1/+A$Je]`L.D9`;5-JDa,d6A",
            ),
            ("pässwörd", "ü", 16, "xGX+SKqQc2/J2e1a", "5#$3O*TX)0E#NM%B", "5#$3Q*VZ)0G#PO%D"),
            ("日本語", "😀", 25, "KhMqOc0Rma92PBAot4txRw61a", ",Y?/#C&@$V7N;#WZ-]`6)C_,0", ",[A/#E&B$X7P;#Y]-_b6)Ea,0"),
            (
                "emoji 🔑",
                "s p a c e",
                43,
                "TK2Rf8Hs0ljIq3b/1tpbPTD5Da81a",
                "0=>Y[5XH?8aWLA<,$9$H+B,[-Hc`^+?N]ZU$I<T0CI&",
                "0?@[^5ZJA8cYNC=,$9$J+D,^-Jeb`+AP_]W$K=V0EK&",
            ),
            (
                "correct horse battery staple",
                "google.com",
                128,
                "wnudI0qso9J2ywfzUm569NKSlVs1a",
                "2[BW`@FX@AcYML.K]04S#7`U)U>9$/5QXWNHBR>M<3/",
                "2^DYbBHZBCe[ON.M_04U#7bW)W@9$/5SZYPJDT@O=3/",
            ),
        ];
        for (master, seed, length, v0, v1, v2) in cases {
            let generator = Generator::new(seed, master, length);
            assert_eq!(generator.generate_password_v0(), v0, "v0 {} {} {}", master, seed, length);
            assert_eq!(generator.generate_password_v1(), v1, "v1 {} {} {}", master, seed, length);
            assert_eq!(generator.generate_password_v2(), v2, "v2 {} {} {}", master, seed, length);
        }
    }

    // Vectors computed with an independent Node.js implementation (crypto.pbkdf2Sync and createHmac).
    #[test]
    fn generates_the_v3_password_with_fixed_vectors() {
        let cases = [
            ("master", "seed", "web-safe", 16, "X(^xh8kIBHvk(vKV"),
            ("master", "seed", "web-safe", 20, "&#adq$=(5s=X51QDV*Zp"),
            ("master", "seed", "alnum", 8, "nAWpo4uN"),
            ("master", "seed", "printable", 20, "(t(:R1LgRWkZLpQdEJQi"),
            ("other", "github", "web-safe", 32, "!)JgAOX$lizHN7_93s+OU25UZmj(n544"),
            (
                "pässwörd 🔑",
                "日本語",
                "printable",
                128,
                "fD-L$xQk#fsvC[x3^h1%-`ZQ(-3qfg|}ap)-Jra[|hX&rMp5RmV;_I7BGXMgo4y$9r$Kx;8j=90#]T65&@SD=zN$wbVXNx==%!PEWsfN4x.[7&ou{wf[0XXegE[mKdBp",
            ),
        ];
        for (master, seed, profile, length, expected) in cases {
            let result = Generator::new(seed, master, length).generate_password_v3(profile).unwrap();
            assert_eq!(result, expected, "{} {} {} {}", master, seed, profile, length);
        }
    }

    #[test]
    fn the_v3_password_is_deterministic() {
        let generate = |seed: &str| Generator::new(seed, "master", 24).generate_password_v3_with_iterations("web-safe", 10).unwrap();
        assert_eq!(generate("seed"), generate("seed"));
        assert_ne!(generate("seed"), generate("other"));
    }

    // A shorter password must not reveal the characters of a longer one for the same seed and profile.
    #[test]
    fn the_v3_length_is_part_of_the_derivation() {
        let short = Generator::new("seed", "master", 16).generate_password_v3_with_iterations("web-safe", 10).unwrap();
        let long = Generator::new("seed", "master", 20).generate_password_v3_with_iterations("web-safe", 10).unwrap();
        let mut remaining: Vec<char> = long.chars().collect();
        let contained = short.chars().all(|character| match remaining.iter().position(|item| *item == character) {
            Some(index) => {
                remaining.remove(index);
                true
            }
            None => false,
        });
        assert!(!contained, "{} is contained in {}", short, long);
    }

    #[test]
    fn the_v3_password_meets_the_classes_of_every_profile() {
        for profile in ["web-safe", "alnum", "printable"] {
            let (full, _) = profile_charsets(profile).unwrap();
            for length in [8usize, 9, 12, 16, 20, 32, 128] {
                let result = Generator::new("seed", "master", length)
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
                    assert!(!result.chars().any(|character| excluded.contains(&character)), "{} {}", profile, result);
                }
            }
        }
    }

    #[test]
    fn the_v3_password_rejects_invalid_input() {
        assert!(Generator::new("seed", "", 16).generate_password_v3("web-safe").is_err());
        assert!(Generator::new("", "master", 16).generate_password_v3("web-safe").is_err());
        assert!(Generator::new("seed", "master", 7).generate_password_v3("web-safe").is_err());
        assert!(Generator::new("seed", "master", 129).generate_password_v3("web-safe").is_err());
        assert!(Generator::new("seed", "master", 16).generate_password_v3("unknown").is_err());
    }
}
