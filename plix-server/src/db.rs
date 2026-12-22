use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use mongodb::{
    Client, Database, IndexModel,
    bson::{DateTime as BsonDateTime, Document, doc},
    options::{ClientOptions, IndexOptions},
};
use tracing::{info, warn};

#[derive(Clone)]
pub struct DbConn {
    db: Option<Database>,
    ready: Arc<AtomicBool>,
}

impl DbConn {
    pub fn disconnected() -> Self {
        Self {
            db: None,
            ready: Arc::new(AtomicBool::new(false)),
        }
    }

    pub async fn connect(uri: &str) -> Self {
        let ready = Arc::new(AtomicBool::new(false));
        let Ok(mut opts) = ClientOptions::parse(uri).await else {
            warn!("Invalid MONGODB_URI — fallback in-memory");
            return Self { db: None, ready };
        };
        opts.connect_timeout = Some(Duration::from_secs(3));
        opts.server_selection_timeout = Some(Duration::from_secs(3));
        opts.max_pool_size = Some(10);
        opts.min_pool_size = Some(2);

        match Client::with_options(opts) {
            Ok(client) => {
                let db = client
                    .default_database()
                    .unwrap_or_else(|| client.database("plix"));
                match db.run_command(doc! { "ping": 1 }).await {
                    Ok(_) => {
                        ready.store(true, Ordering::Relaxed);
                        info!("MongoDB connected — {}", db.name());
                        Self::ensure_indexes(&db).await;
                        Self {
                            db: Some(db),
                            ready,
                        }
                    }
                    Err(e) => {
                        warn!("MongoDB unavailable ({e}) — fallback in-memory");
                        Self {
                            db: Some(db),
                            ready,
                        }
                    }
                }
            }
            Err(e) => {
                warn!("MongoDB client init failed ({e}) — fallback in-memory");
                Self { db: None, ready }
            }
        }
    }

    async fn ensure_indexes(db: &Database) {
        let unique = IndexOptions::builder().unique(true).build();
        let ttl = IndexOptions::builder()
            .expire_after(Duration::from_secs(30 * 86400))
            .build();
        for (name, keys, options) in [
            ("media", doc! {"tmdb_id":1,"type":1}, unique.clone()),
            ("requestedmovies", doc! {"tmdb_id":1}, unique),
            ("eventlogs", doc! {"t":1}, ttl),
        ] {
            let index = IndexModel::builder().keys(keys).options(options).build();
            if let Err(e) = db.collection::<Document>(name).create_index(index).await {
                warn!("Cannot ensure index on {name}: {e}");
            }
        }
    }

    pub fn is_ready(&self) -> bool {
        self.ready.load(Ordering::Relaxed)
    }

    pub fn database(&self) -> Option<&Database> {
        if self.is_ready() {
            self.db.as_ref()
        } else {
            None
        }
    }

    pub async fn find_media(&self, tmdb_id: &str, media_type: &str) -> Option<serde_json::Value> {
        let db = self.database()?;
        let col = db.collection::<Document>("media");
        let doc = col
            .find_one(doc! { "tmdb_id": tmdb_id, "type": media_type })
            .await
            .ok()??;
        let agg = doc.get_document("aggregated_data").ok()?;
        serde_json::to_value(agg).ok()
    }

    pub async fn upsert_media(
        &self,
        tmdb_id: &str,
        media_type: &str,
        title: &str,
        original_title: &str,
        year: Option<i64>,
        aggregated: &serde_json::Value,
    ) {
        let Some(db) = self.database() else { return };
        let Ok(agg_bson) = mongodb::bson::to_bson(aggregated) else {
            return;
        };
        let col = db.collection::<Document>("media");
        let opts = mongodb::options::UpdateOptions::builder()
            .upsert(true)
            .build();
        if let Err(e) = col
            .update_one(
                doc! { "tmdb_id": tmdb_id, "type": media_type },
                doc! {
                    "$set": {
                        "tmdb_id": tmdb_id,
                        "type": media_type,
                        "title": title,
                        "original_title": original_title,
                        "year": year,
                        "aggregated_data": agg_bson,
                        "last_synced_at": BsonDateTime::now(),
                        "updatedAt": BsonDateTime::now(),
                    },
                    "$setOnInsert": {"createdAt": BsonDateTime::now()}
                },
            )
            .with_options(opts)
            .await
        {
            warn!("Could not cache media: {e}");
        }
    }

    pub async fn log_event(&self, event_type: &str, meta: serde_json::Value, ip: &str) -> bool {
        let Some(db) = self.database() else {
            return false;
        };
        let meta_bson =
            mongodb::bson::to_bson(&meta).unwrap_or(mongodb::bson::Bson::Document(doc! {}));
        let col = db.collection::<Document>("eventlogs");
        col.insert_one(doc! {
            "type": event_type,
            "meta": meta_bson,
            "ip": ip,
            "t": BsonDateTime::now(),
            "createdAt": BsonDateTime::now(),
            "updatedAt": BsonDateTime::now(),
        })
        .await
        .is_ok()
    }

    pub async fn upsert_requested_movie(
        &self,
        tmdb_id: i64,
        media_type: &str,
        imdb_id: &str,
        title: &str,
        year: Option<i64>,
    ) -> bool {
        let Some(db) = self.database() else {
            return false;
        };
        let col = db.collection::<Document>("requestedmovies");
        let opts = mongodb::options::UpdateOptions::builder()
            .upsert(true)
            .build();
        col.update_one(
            doc! { "tmdb_id": tmdb_id },
            doc! {
                "$set": {
                    "tmdb_id": tmdb_id,
                    "type": media_type,
                    "imdb_id": imdb_id,
                    "title": title,
                    "year": year,
                    "last_requested_at": BsonDateTime::now(),
                    "updatedAt": BsonDateTime::now(),
                },
                "$setOnInsert": {"createdAt": BsonDateTime::now()},
                "$inc": { "count": 1 }
            },
        )
        .with_options(opts)
        .await
        .is_ok()
    }
}
