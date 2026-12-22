use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;

#[derive(Clone)]
pub struct TtlCache<V> {
    inner: Arc<RwLock<HashMap<String, (Instant, V)>>>,
    ttl: Duration,
    max_entries: usize,
}

impl<V: Clone> TtlCache<V> {
    pub fn new(ttl: Duration, max_entries: usize) -> Self {
        Self {
            inner: Arc::new(RwLock::new(HashMap::new())),
            ttl,
            max_entries,
        }
    }

    pub async fn get(&self, key: &str) -> Option<V> {
        let map = self.inner.read().await;
        if let Some((at, val)) = map.get(key)
            && at.elapsed() < self.ttl
        {
            return Some(val.clone());
        }
        None
    }

    pub async fn clear(&self) {
        self.inner.write().await.clear();
    }

    pub async fn set(&self, key: String, val: V) {
        let mut map = self.inner.write().await;
        if map.len() >= self.max_entries && !map.contains_key(&key) {
            map.retain(|_, (at, _)| at.elapsed() < self.ttl);
            if map.len() >= self.max_entries
                && let Some(oldest) = map
                    .iter()
                    .min_by_key(|(_, (at, _))| *at)
                    .map(|(k, _)| k.clone())
            {
                map.remove(&oldest);
            }
        }
        map.insert(key, (Instant::now(), val));
    }
}
