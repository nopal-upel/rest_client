use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use redis::AsyncCommands;
use tracing::warn;

use crate::cache::TtlCache;

#[derive(Clone)]
pub struct CacheBackend {
    client: Option<redis::Client>,
    ready: Arc<AtomicBool>,
    mem: TtlCache<String>,
}

impl CacheBackend {
    pub fn disconnected() -> Self {
        Self {
            client: None,
            ready: Arc::new(AtomicBool::new(false)),
            mem: TtlCache::new(Duration::from_secs(300), 500),
        }
    }

    pub async fn connect(url: &str) -> Self {
        let ready = Arc::new(AtomicBool::new(false));
        let mem = TtlCache::new(Duration::from_secs(300), 500);
        let client = redis::Client::open(url).ok();
        if let Some(ref c) = client {
            match tokio::time::timeout(Duration::from_secs(3), c.get_multiplexed_async_connection())
                .await
            {
                Ok(Ok(mut conn)) => {
                    let ping: redis::RedisResult<String> =
                        redis::cmd("PING").query_async(&mut conn).await;
                    if ping.is_ok() {
                        ready.store(true, Ordering::Relaxed);
                    }
                }
                _ => {
                    warn!("Redis unavailable — fallback in-memory cache");
                }
            }
        }
        Self { client, ready, mem }
    }

    pub fn is_ready(&self) -> bool {
        self.ready.load(Ordering::Relaxed)
    }

    pub async fn get_json<T: serde::de::DeserializeOwned>(&self, key: &str) -> Option<T> {
        if self.is_ready()
            && let Some(ref c) = self.client
            && let Ok(mut conn) = c.get_multiplexed_async_connection().await
        {
            let raw: redis::RedisResult<Option<String>> = conn.get(key).await;
            if let Ok(Some(s)) = raw
                && let Ok(v) = serde_json::from_str::<T>(&s)
            {
                return Some(v);
            }
        }
        if let Some(s) = self.mem.get(key).await
            && let Ok(v) = serde_json::from_str::<T>(&s)
        {
            return Some(v);
        }
        None
    }

    pub async fn set_json<T: serde::Serialize>(&self, key: String, val: &T, ttl_secs: u64) {
        let Ok(s) = serde_json::to_string(val) else {
            return;
        };
        if self.is_ready()
            && let Some(ref c) = self.client
            && let Ok(mut conn) = c.get_multiplexed_async_connection().await
        {
            let res: redis::RedisResult<()> = conn.set_ex(&key, &s, ttl_secs).await;
            if res.is_ok() {
                return;
            }
        }
        self.mem.set(key, s).await;
    }
}
