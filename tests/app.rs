use wasm_bindgen::JsValue;
use wasm_bindgen_futures::JsFuture;
use wasm_bindgen_test::{wasm_bindgen_test, wasm_bindgen_test_configure};

wasm_bindgen_test_configure!(run_in_browser);

// Test natiu de Rust, sense APIs del navegador.
#[test]
fn rust_test() {
    assert_eq!(1, 1);
}

// Test al navegador amb una promesa de JavaScript.
#[wasm_bindgen_test]
async fn web_test() {
    let promise = js_sys::Promise::resolve(&JsValue::from(42));
    let value = JsFuture::from(promise).await.unwrap();
    assert_eq!(value, JsValue::from(42));
}
