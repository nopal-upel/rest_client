use std::sync::Arc;

use base64::{
    Engine,
    engine::general_purpose::{STANDARD as B64, URL_SAFE_NO_PAD as B64U},
};
use wasmtime::{Engine as WasmEngine, Module, Store};

use crate::state::{AppState, UA};

pub fn decode_b64_flexible(s: &str) -> Result<Vec<u8>, String> {
    let clean = s.trim().replace('-', "+").replace('_', "/");
    let pad = (4 - (clean.len() % 4)) % 4;
    let padded = format!("{clean}{}", "=".repeat(pad));
    B64.decode(padded.as_bytes())
        .or_else(|_| B64U.decode(s.trim().as_bytes()))
        .map_err(|e| format!("base64 decode: {e}"))
}

pub async fn fetch_wasm_bytes(state: &AppState, wasm_url: &str) -> Result<Arc<Vec<u8>>, String> {
    if let Some(cached) = state.wasm_cache.get(wasm_url).await {
        return Ok(cached);
    }
    let resp = state
        .http
        .get(wasm_url)
        .header("User-Agent", UA)
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| format!("wasm fetch: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("wasm upstream {}", resp.status()));
    }
    let bytes = Arc::new(
        resp.bytes()
            .await
            .map_err(|e| format!("wasm bytes: {e}"))?
            .to_vec(),
    );
    state
        .wasm_cache
        .set(wasm_url.to_string(), bytes.clone())
        .await;
    Ok(bytes)
}

pub fn decrypt_with_wasm(wasm_bytes: &[u8], encrypted_b64: &str) -> Result<Vec<String>, String> {
    let enc = decode_b64_flexible(encrypted_b64)?;
    if enc.is_empty() {
        return Ok(Vec::new());
    }

    let engine = WasmEngine::default();
    let module = Module::new(&engine, wasm_bytes).map_err(|e| format!("wasm compile: {e}"))?;
    let mut store = Store::new(&engine, ());
    let instance = wasmtime::Instance::new(&mut store, &module, &[])
        .map_err(|e| format!("wasm instantiate: {e}"))?;

    let memory = instance
        .get_memory(&mut store, "memory")
        .ok_or_else(|| "wasm missing memory export".to_string())?;
    let alloc = instance
        .get_typed_func::<i32, i32>(&mut store, "alloc")
        .map_err(|e| format!("wasm missing alloc: {e}"))?;
    let decrypt = instance
        .get_typed_func::<(i32, i32), i32>(&mut store, "decrypt")
        .map_err(|e| format!("wasm missing decrypt: {e}"))?;

    let len = i32::try_from(enc.len()).map_err(|_| "payload too large".to_string())?;
    let ptr = alloc
        .call(&mut store, len)
        .map_err(|e| format!("wasm alloc call: {e}"))?;
    let ptr_usize = usize::try_from(ptr).map_err(|_| "invalid wasm ptr".to_string())?;

    memory
        .write(&mut store, ptr_usize, &enc)
        .map_err(|e| format!("wasm memory write: {e}"))?;

    let out_len = decrypt
        .call(&mut store, (ptr, len))
        .map_err(|e| format!("wasm decrypt call: {e}"))?;
    if out_len <= 0 {
        return Ok(Vec::new());
    }
    let out_usize = usize::try_from(out_len).map_err(|_| "invalid out_len".to_string())?;
    let mut buf = vec![0u8; out_usize];
    memory
        .read(&mut store, ptr_usize + 12, &mut buf)
        .map_err(|e| format!("wasm memory read: {e}"))?;

    let txt = String::from_utf8_lossy(&buf);
    Ok(txt
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .collect())
}
