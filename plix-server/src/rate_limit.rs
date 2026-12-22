use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

const MAX_ATTEMPTS: u32 = 5;
const WINDOW: Duration = Duration::from_secs(15 * 60);

#[derive(Clone, Default)]
pub struct LoginRateLimiter {
    attempts: Arc<Mutex<HashMap<String, (u32, Instant)>>>,
}

impl LoginRateLimiter {
    pub async fn check(&self, ip: &str) -> Result<(), u64> {
        let mut map = self.attempts.lock().await;
        let now = Instant::now();
        if map.len() > 1000 {
            map.retain(|_, (_, reset_at)| now < *reset_at);
        }
        if let Some((count, reset_at)) = map.get(ip) {
            if now < *reset_at {
                if *count >= MAX_ATTEMPTS {
                    return Err(reset_at.duration_since(now).as_secs().max(1));
                }
            } else {
                map.insert(ip.to_string(), (0, now + WINDOW));
            }
        } else {
            map.insert(ip.to_string(), (0, now + WINDOW));
        }
        Ok(())
    }

    pub async fn record_failure(&self, ip: &str) {
        let mut map = self.attempts.lock().await;
        let now = Instant::now();
        let entry = map.entry(ip.to_string()).or_insert((0, now + WINDOW));
        if now >= entry.1 {
            *entry = (1, now + WINDOW);
        } else {
            entry.0 += 1;
        }
    }

    pub async fn clear(&self, ip: &str) {
        self.attempts.lock().await.remove(ip);
    }
}
