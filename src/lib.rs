use wasm_bindgen::prelude::*;
mod password_generator;

// Punt d'entrada quan arrenca el mòdul al navegador.
#[wasm_bindgen(start)]
pub fn main_js() -> Result<(), JsValue> {
  // Amb les assertions de debug, els errors surten millor a la consola.
  #[cfg(debug_assertions)]
  console_error_panic_hook::set_once();

  Ok(())
}

#[wasm_bindgen]
pub fn generate_v0(master: &str, seed: &str, length: usize) -> Result<String, JsValue> {
  let generator = password_generator::Generator::new(seed, master, length);
  let res = generator.generate_password_v0();
  Ok(res)
}

#[wasm_bindgen]
pub fn generate_v1(master: &str, seed: &str, length: usize) -> Result<String, JsValue> {
  let generator = password_generator::Generator::new(seed, master, length);
  let res = generator.generate_password_v1();
  Ok(res)
}

#[wasm_bindgen]
pub fn generate_v2(master: &str, seed: &str, length: usize) -> Result<String, JsValue> {
  let generator = password_generator::Generator::new(seed, master, length);
  let res = generator.generate_password_v2();
  Ok(res)
}

#[wasm_bindgen]
pub fn generate_v3(master: &str, seed: &str, profile: &str, length: usize) -> Result<String, JsValue> {
  let generator = password_generator::Generator::new(seed, master, length);
  generator
    .generate_password_v3(profile)
    .map_err(|message| JsValue::from_str(&message))
}
