use wasm_bindgen::prelude::*;
mod password_generator;

use password_generator::Generator;

// Entry point when the module starts in the browser.
#[wasm_bindgen(start)]
pub fn main_js() -> Result<(), JsValue> {
  // In debug builds, panics are reported to the browser console.
  #[cfg(debug_assertions)]
  console_error_panic_hook::set_once();

  Ok(())
}

#[wasm_bindgen]
pub fn generate_v0(master: &str, seed: &str, length: usize) -> String {
  Generator::new(seed, master, length).generate_password_v0()
}

#[wasm_bindgen]
pub fn generate_v1(master: &str, seed: &str, length: usize) -> String {
  Generator::new(seed, master, length).generate_password_v1()
}

#[wasm_bindgen]
pub fn generate_v2(master: &str, seed: &str, length: usize) -> String {
  Generator::new(seed, master, length).generate_password_v2()
}

#[wasm_bindgen]
pub fn generate_v3(master: &str, seed: &str, profile: &str, length: usize) -> Result<String, JsValue> {
  Generator::new(seed, master, length)
    .generate_password_v3(profile)
    .map_err(|message| JsValue::from_str(&message))
}
