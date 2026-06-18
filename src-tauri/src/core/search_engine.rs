use super::note_repository::Note;
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchNotesInput {
    pub query: String,
    pub limit: Option<usize>,
    pub include_deleted: Option<bool>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub note: Note,
    pub score: f64,
    pub match_reason: MatchReason,
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize)]
pub enum MatchReason {
    #[serde(rename = "原文命中")]
    RawTextHit,
    #[serde(rename = "FTS 命中")]
    FtsHit,
    #[serde(rename = "字符相似")]
    Similarity,
    #[serde(rename = "最近记录")]
    Recent,
    #[serde(rename = "回收站")]
    Trash,
}

struct ScoredNote {
    note: Note,
    like_score: f64,
    fts_score: f64,
    similarity_score: f64,
    recency_score: f64,
}

pub fn search_notes(conn: &Connection, input: SearchNotesInput) -> Result<Vec<SearchResult>, String> {
    let query = input.query.trim();
    let limit = input.limit.unwrap_or(30).clamp(1, 100);
    if query.is_empty() {
        let result = recent_notes(conn, limit, input.include_deleted.unwrap_or(false))?;
        record_search_event(conn, query, result.len())?;
        return Ok(result);
    }

    let include_deleted = input.include_deleted.unwrap_or(false);
    let mut scored = seed_notes(conn, query, include_deleted)?;
    add_fts_scores(conn, query, include_deleted, &mut scored)?;

    let mut results = scored
        .into_values()
        .map(|item| {
            let final_score = item.like_score * 0.35
                + item.fts_score * 0.35
                + item.similarity_score * 0.20
                + item.recency_score * 0.10;
            let match_reason = choose_reason(&item, include_deleted);
            SearchResult {
                snippet: make_snippet(&item.note.raw_text, query),
                note: item.note,
                score: round_score(final_score),
                match_reason,
            }
        })
        .filter(|result| result.score > 0.08)
        .collect::<Vec<_>>();

    results.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.note.created_at.cmp(&a.note.created_at))
    });
    results.truncate(limit);

    record_search_event(conn, query, results.len())?;
    Ok(results)
}

fn seed_notes(
    conn: &Connection,
    query: &str,
    include_deleted: bool,
) -> Result<HashMap<String, ScoredNote>, String> {
    let deleted_clause = if include_deleted { "1 = 1" } else { "is_deleted = 0" };
    let mut stmt = conn
        .prepare(&format!(
            "SELECT * FROM notes WHERE {} ORDER BY created_at DESC LIMIT 500",
            deleted_clause
        ))
        .map_err(|error| error.to_string())?;

    let rows = stmt
        .query_map([], super::note_repository::map_note_for_search)
        .map_err(|error| error.to_string())?;
    let query_lower = query.to_lowercase();
    let mut map = HashMap::new();

    for note in rows {
        let note = note.map_err(|error| error.to_string())?;
        let text_lower = note.raw_text.to_lowercase();
        let like_score = if text_lower.contains(&query_lower) { 1.0 } else { 0.0 };
        let similarity_score = simple_similarity(query, &note.raw_text);
        let recency_score = recency_score(&note.created_at);

        if like_score > 0.0 || similarity_score > 0.16 {
            map.insert(
                note.id.clone(),
                ScoredNote {
                    note,
                    like_score,
                    fts_score: 0.0,
                    similarity_score,
                    recency_score,
                },
            );
        }
    }

    Ok(map)
}

fn add_fts_scores(
    conn: &Connection,
    query: &str,
    include_deleted: bool,
    scored: &mut HashMap<String, ScoredNote>,
) -> Result<(), String> {
    let escaped = format!("\"{}\"", query.replace('"', "\"\""));
    let deleted_clause = if include_deleted { "1 = 1" } else { "n.is_deleted = 0" };
    let sql = format!(
        "SELECT n.*, bm25(notes_fts) AS rank
         FROM notes_fts
         JOIN notes n ON n.id = notes_fts.note_id
         WHERE notes_fts MATCH ?1 AND {}
         ORDER BY rank
         LIMIT 80",
        deleted_clause
    );

    let mut stmt = match conn.prepare(&sql) {
        Ok(stmt) => stmt,
        Err(_) => return Ok(()),
    };

    let rows = match stmt.query_map(params![escaped], |row| {
        let note = super::note_repository::map_note_for_search(row)?;
        let rank: f64 = row.get("rank").unwrap_or(-1.0);
        Ok((note, rank))
    }) {
        Ok(rows) => rows,
        Err(_) => return Ok(()),
    };

    for row in rows {
        let (note, rank) = row.map_err(|error| error.to_string())?;
        let fts_score = (1.0 / (1.0 + rank.abs())).clamp(0.0, 1.0);
        scored
            .entry(note.id.clone())
            .and_modify(|item| item.fts_score = item.fts_score.max(fts_score))
            .or_insert_with(|| ScoredNote {
                note: note.clone(),
                like_score: 0.0,
                fts_score,
                similarity_score: simple_similarity(query, &note.raw_text),
                recency_score: recency_score(&note.created_at),
            });
    }

    Ok(())
}

fn recent_notes(conn: &Connection, limit: usize, include_deleted: bool) -> Result<Vec<SearchResult>, String> {
    let deleted_clause = if include_deleted { "1 = 1" } else { "is_deleted = 0" };
    let sql = format!(
        "SELECT * FROM notes WHERE {} ORDER BY created_at DESC LIMIT ?1",
        deleted_clause
    );
    let mut stmt = conn.prepare(&sql).map_err(|error| error.to_string())?;
    let notes = stmt
        .query_map(params![limit as i64], super::note_repository::map_note_for_search)
        .map_err(|error| error.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;

    Ok(notes
        .into_iter()
        .map(|note| SearchResult {
            score: round_score(recency_score(&note.created_at)),
            snippet: note.raw_text.chars().take(96).collect(),
            match_reason: if note.is_deleted {
                MatchReason::Trash
            } else {
                MatchReason::Recent
            },
            note,
        })
        .collect())
}

fn choose_reason(item: &ScoredNote, include_deleted: bool) -> MatchReason {
    if include_deleted && item.note.is_deleted {
        return MatchReason::Trash;
    }

    if item.like_score >= item.fts_score && item.like_score >= item.similarity_score && item.like_score > 0.0 {
        MatchReason::RawTextHit
    } else if item.fts_score >= item.similarity_score && item.fts_score > 0.0 {
        MatchReason::FtsHit
    } else if item.similarity_score > 0.0 {
        MatchReason::Similarity
    } else {
        MatchReason::Recent
    }
}

fn simple_similarity(query: &str, text: &str) -> f64 {
    let query_chars = query.chars().filter(|c| !c.is_whitespace()).collect::<Vec<_>>();
    if query_chars.is_empty() {
        return 0.0;
    }

    let text_lower = text.to_lowercase();
    let hits = query_chars
        .iter()
        .filter(|ch| text_lower.contains(&ch.to_string().to_lowercase()))
        .count();

    (hits as f64 / query_chars.len() as f64).clamp(0.0, 1.0)
}

fn recency_score(created_at: &str) -> f64 {
    let parsed = DateTime::parse_from_rfc3339(created_at)
        .map(|value| value.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now());
    let age_hours = (Utc::now() - parsed).num_hours().max(0) as f64;
    (1.0 / (1.0 + age_hours / 72.0)).clamp(0.0, 1.0)
}

fn make_snippet(text: &str, query: &str) -> String {
    let max_len = 120;
    if text.chars().count() <= max_len {
        return text.to_string();
    }

    let lower = text.to_lowercase();
    let query_lower = query.to_lowercase();
    let start_byte = lower.find(&query_lower).unwrap_or(0);
    let start_char = text[..start_byte].chars().count().saturating_sub(24);
    let snippet = text.chars().skip(start_char).take(max_len).collect::<String>();
    if start_char > 0 {
        format!("...{}", snippet)
    } else {
        snippet
    }
}

fn record_search_event(conn: &Connection, query: &str, result_count: usize) -> Result<(), String> {
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO search_events (id, query, result_count, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![id, query, result_count as i64, now],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn round_score(score: f64) -> f64 {
    (score * 1000.0).round() / 1000.0
}
