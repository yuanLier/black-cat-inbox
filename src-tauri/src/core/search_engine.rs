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

pub fn search_notes(
    conn: &Connection,
    input: SearchNotesInput,
) -> Result<Vec<SearchResult>, String> {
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
    let deleted_clause = if include_deleted {
        "1 = 1"
    } else {
        "is_deleted = 0"
    };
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
        let like_score = if text_lower.contains(&query_lower) {
            1.0
        } else {
            0.0
        };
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
    let deleted_clause = if include_deleted {
        "1 = 1"
    } else {
        "n.is_deleted = 0"
    };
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

fn recent_notes(
    conn: &Connection,
    limit: usize,
    include_deleted: bool,
) -> Result<Vec<SearchResult>, String> {
    let deleted_clause = if include_deleted {
        "1 = 1"
    } else {
        "is_deleted = 0"
    };
    let sql = format!(
        "SELECT * FROM notes WHERE {} ORDER BY created_at DESC LIMIT ?1",
        deleted_clause
    );
    let mut stmt = conn.prepare(&sql).map_err(|error| error.to_string())?;
    let notes = stmt
        .query_map(
            params![limit as i64],
            super::note_repository::map_note_for_search,
        )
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

    if item.like_score >= item.fts_score
        && item.like_score >= item.similarity_score
        && item.like_score > 0.0
    {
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
    let query_chars = query
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect::<Vec<_>>();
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
    let snippet = text
        .chars()
        .skip(start_char)
        .take(max_len)
        .collect::<String>();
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::note_repository::{create_note, CreateNoteInput};
    use rusqlite::Connection;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(include_str!("../db/migrations/001_init.sql"))
            .unwrap();
        conn
    }

    fn seed(conn: &mut Connection, lines: &[&str]) {
        for text in lines {
            create_note(
                conn,
                CreateNoteInput {
                    raw_text: text.to_string(),
                    source: None,
                },
            )
            .unwrap();
        }
    }

    #[test]
    fn empty_query_returns_recent() {
        let mut conn = setup();
        seed(&mut conn, &["第一张纸条", "第二张纸条"]);
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert!(!results.is_empty());
    }

    #[test]
    fn exact_match_scores_high() {
        let mut conn = setup();
        seed(&mut conn, &["今天去了星巴克喝咖啡", "完全没有关系的纸条"]);
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "星巴克".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert!(!results.is_empty());
        let top = &results[0];
        assert!(top.note.raw_text.contains("星巴克"));
    }

    #[test]
    fn no_match_returns_empty() {
        let mut conn = setup();
        seed(&mut conn, &["一条普通纸条"]);
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "zzzzzzzzzzz_no_match".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert!(results.is_empty());
    }

    #[test]
    fn deleted_notes_excluded_by_default() {
        let mut conn = setup();
        seed(&mut conn, &["可见纸条"]);
        let note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "被删除的纸条".to_string(),
                source: None,
            },
        )
        .unwrap();
        crate::core::note_repository::delete_note(&conn, &note.id).unwrap();

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "纸条".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(results.len(), 1);
        assert!(!results[0].note.is_deleted);
    }

    #[test]
    fn include_deleted_shows_trash() {
        let mut conn = setup();
        seed(&mut conn, &["可见纸条"]);
        let note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "回收站里的纸条".to_string(),
                source: None,
            },
        )
        .unwrap();
        crate::core::note_repository::delete_note(&conn, &note.id).unwrap();

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "纸条".to_string(),
                limit: None,
                include_deleted: Some(true),
            },
        )
        .unwrap();
        assert_eq!(results.len(), 2);
    }

    #[test]
    fn similarity_score_fills_gaps() {
        let mut conn = setup();
        seed(&mut conn, &["项目管理实战经验分享"]);
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "项目经验".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        assert_eq!(results.len(), 1);
    }

    #[test]
    fn results_sorted_by_score_desc() {
        let mut conn = setup();
        seed(
            &mut conn,
            &["咖啡店", "星巴克咖啡店推荐", "今天喝了一杯好咖啡"],
        );
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "咖啡".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        for i in 1..results.len() {
            assert!(results[i - 1].score >= results[i].score);
        }
    }

    #[test]
    fn search_respects_limit() {
        let mut conn = setup();
        seed(&mut conn, &["咖啡豆", "咖啡杯", "咖啡店"]);
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "咖啡".to_string(),
                limit: Some(2),
                include_deleted: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 2);
    }

    #[test]
    fn quoted_query_does_not_break_search() {
        let mut conn = setup();
        seed(&mut conn, &["他说「今天喝咖啡」"]);
        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "「今天喝咖啡」".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert!(results[0].snippet.contains("今天喝咖啡"));
    }

    #[test]
    fn records_each_search_event() {
        let mut conn = setup();
        seed(&mut conn, &["一张可搜索的纸条"]);
        search_notes(
            &conn,
            SearchNotesInput {
                query: "纸条".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();
        search_notes(
            &conn,
            SearchNotesInput {
                query: "".to_string(),
                limit: None,
                include_deleted: None,
            },
        )
        .unwrap();

        let event_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM search_events", [], |row| row.get(0))
            .unwrap();
        assert_eq!(event_count, 2);
    }
}
