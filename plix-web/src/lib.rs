//! Plix browser client. Routing, templates and media logic are also tested natively.
pub mod catalog;
pub mod media;
pub mod view;

#[cfg(target_arch = "wasm32")]
mod browser;
#[cfg(target_arch = "wasm32")]
mod player;
