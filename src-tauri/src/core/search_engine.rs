use super::note_repository::{self, Note, NoteFilter};
use super::organization::normalize_organization_name;
use chrono::{DateTime, Duration, Local, Utc};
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
    pub scope: Option<NoteFilter>,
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
    #[serde(rename = "主题命中")]
    TopicHit,
    #[serde(rename = "标签命中")]
    TagHit,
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
    topic_score: f64,
    tag_score: f64,
    similarity_score: f64,
    recency_score: f64,
}

pub fn search_notes(
    conn: &Connection,
    input: SearchNotesInput,
) -> Result<Vec<SearchResult>, String> {
    let query = input.query.trim();
    let limit = input.limit.unwrap_or(30).clamp(1, 100);
    let scope = input.scope.unwrap_or_else(|| {
        if input.include_deleted.unwrap_or(false) {
            NoteFilter::Trash
        } else {
            NoteFilter::All
        }
    });
    if query.is_empty() {
        let result = recent_notes(conn, limit, scope)?;
        record_search_event(conn, query, result.len())?;
        return Ok(result);
    }

    let mut scored = seed_notes(conn, query, scope)?;
    add_fts_scores(conn, query, scope, &mut scored)?;
    hydrate_scored_notes(conn, query, &mut scored)?;

    let mut results = scored
        .into_values()
        .map(|item| {
            let final_score = item.like_score * 0.30
                + item.fts_score * 0.24
                + item.topic_score * 0.22
                + item.tag_score * 0.20
                + item.similarity_score * 0.10
                + item.recency_score * 0.06;
            let match_reason = choose_reason(&item, scope);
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

fn scope_clause(scope: NoteFilter, cutoff_param_index: Option<usize>) -> (String, Option<String>) {
    match scope {
        NoteFilter::All => ("is_deleted = 0".to_string(), None),
        NoteFilter::Today => (
            format!(
                "is_deleted = 0 AND created_at >= ?{}",
                cutoff_param_index.unwrap_or(1)
            ),
            Some(local_today_start_utc().to_rfc3339()),
        ),
        NoteFilter::Week => (
            format!(
                "is_deleted = 0 AND created_at >= ?{}",
                cutoff_param_index.unwrap_or(1)
            ),
            Some((Utc::now() - Duration::days(7)).to_rfc3339()),
        ),
        NoteFilter::Favorite => ("is_deleted = 0 AND is_favorite = 1".to_string(), None),
        NoteFilter::Trash => ("is_deleted = 1".to_string(), None),
    }
}

fn seed_notes(
    conn: &Connection,
    query: &str,
    scope: NoteFilter,
) -> Result<HashMap<String, ScoredNote>, String> {
    let (scope_sql, cutoff) = scope_clause(scope, Some(1));
    let mut stmt = conn
        .prepare(&format!(
            "SELECT * FROM notes WHERE {} ORDER BY created_at DESC LIMIT 500",
            scope_sql
        ))
        .map_err(|error| error.to_string())?;

    let rows = if let Some(cutoff) = cutoff {
        stmt.query_map(params![cutoff], super::note_repository::map_note_for_search)
            .map_err(|error| error.to_string())?
    } else {
        stmt.query_map([], super::note_repository::map_note_for_search)
            .map_err(|error| error.to_string())?
    };
    let query_lower = query.to_lowercase();
    let normalized_query = normalize_organization_name(query);
    let mut notes = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    note_repository::hydrate_notes(conn, &mut notes)?;
    let mut map = HashMap::new();

    for note in notes {
        let text_lower = note.raw_text.to_lowercase();
        let like_score = if text_lower.contains(&query_lower) {
            1.0
        } else {
            0.0
        };
        let topic_score = note
            .topic
            .as_ref()
            .map(|topic| organization_match_score(&topic.name, &normalized_query, &query_lower))
            .unwrap_or(0.0);
        let tag_score = note
            .tags
            .iter()
            .map(|tag| organization_match_score(&tag.name, &normalized_query, &query_lower))
            .fold(0.0, f64::max);
        let similarity_score = simple_similarity(query, &note.raw_text);
        let recency_score = recency_score(&note.created_at);

        if like_score > 0.0 || topic_score > 0.0 || tag_score > 0.0 || similarity_score > 0.16 {
            map.insert(
                note.id.clone(),
                ScoredNote {
                    note,
                    like_score,
                    fts_score: 0.0,
                    topic_score,
                    tag_score,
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
    scope: NoteFilter,
    scored: &mut HashMap<String, ScoredNote>,
) -> Result<(), String> {
    let escaped = format!("\"{}\"", query.replace('"', "\"\""));
    let (scope_sql, cutoff) = scope_clause(scope, Some(2));
    let sql = format!(
        "SELECT n.*, bm25(notes_fts) AS rank
         FROM notes_fts
         JOIN notes n ON n.id = notes_fts.note_id
         WHERE notes_fts MATCH ?1 AND {}
         ORDER BY rank
         LIMIT 80",
        scope_sql
    );

    let mut stmt = match conn.prepare(&sql) {
        Ok(stmt) => stmt,
        Err(_) => return Ok(()),
    };

    let rows = if let Some(cutoff) = cutoff {
        match stmt.query_map(params![escaped, cutoff], |row| {
            let note = super::note_repository::map_note_for_search(row)?;
            let rank: f64 = row.get("rank").unwrap_or(-1.0);
            Ok((note, rank))
        }) {
            Ok(rows) => rows.collect::<Result<Vec<_>, _>>(),
            Err(_) => return Ok(()),
        }
    } else {
        match stmt.query_map(params![escaped], |row| {
            let note = super::note_repository::map_note_for_search(row)?;
            let rank: f64 = row.get("rank").unwrap_or(-1.0);
            Ok((note, rank))
        }) {
            Ok(rows) => rows.collect::<Result<Vec<_>, _>>(),
            Err(_) => return Ok(()),
        }
    };
    let rows = match rows {
        Ok(rows) => rows,
        Err(_) => return Ok(()),
    };

    for row in rows {
        let (note, rank) = row;
        let fts_score: f64 = (1.0 / (1.0 + rank.abs())).clamp(0.0, 1.0);
        scored
            .entry(note.id.clone())
            .and_modify(|item| item.fts_score = item.fts_score.max(fts_score))
            .or_insert_with(|| ScoredNote {
                note: note.clone(),
                like_score: 0.0,
                fts_score,
                topic_score: 0.0,
                tag_score: 0.0,
                similarity_score: simple_similarity(query, &note.raw_text),
                recency_score: recency_score(&note.created_at),
            });
    }

    Ok(())
}

fn recent_notes(
    conn: &Connection,
    limit: usize,
    scope: NoteFilter,
) -> Result<Vec<SearchResult>, String> {
    let (sql, cutoff) = match scope {
        NoteFilter::All => (
            "SELECT * FROM notes WHERE is_deleted = 0 ORDER BY created_at DESC LIMIT ?1".to_string(),
            None,
        ),
        NoteFilter::Favorite => (
            "SELECT * FROM notes WHERE is_deleted = 0 AND is_favorite = 1 ORDER BY created_at DESC LIMIT ?1".to_string(),
            None,
        ),
        NoteFilter::Trash => (
            "SELECT * FROM notes WHERE is_deleted = 1 ORDER BY created_at DESC LIMIT ?1".to_string(),
            None,
        ),
        NoteFilter::Today => (
            "SELECT * FROM notes WHERE is_deleted = 0 AND created_at >= ?1 ORDER BY created_at DESC LIMIT ?2".to_string(),
            Some(local_today_start_utc().to_rfc3339()),
        ),
        NoteFilter::Week => (
            "SELECT * FROM notes WHERE is_deleted = 0 AND created_at >= ?1 ORDER BY created_at DESC LIMIT ?2".to_string(),
            Some((Utc::now() - Duration::days(7)).to_rfc3339()),
        ),
    };
    let mut stmt = conn.prepare(&sql).map_err(|error| error.to_string())?;
    let mut notes = if let Some(cutoff) = cutoff {
        stmt.query_map(
            params![cutoff, limit as i64],
            super::note_repository::map_note_for_search,
        )
        .map_err(|error| error.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?
    } else {
        stmt.query_map(
            params![limit as i64],
            super::note_repository::map_note_for_search,
        )
        .map_err(|error| error.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?
    };
    note_repository::hydrate_notes(conn, &mut notes)?;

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

fn choose_reason(item: &ScoredNote, scope: NoteFilter) -> MatchReason {
    if matches!(scope, NoteFilter::Trash) && item.note.is_deleted {
        return MatchReason::Trash;
    }

    if item.like_score > 0.0 {
        MatchReason::RawTextHit
    } else if item.topic_score > 0.0 {
        MatchReason::TopicHit
    } else if item.tag_score > 0.0 {
        MatchReason::TagHit
    } else if item.fts_score > 0.0 {
        MatchReason::RawTextHit
    } else if item.similarity_score > 0.0 {
        MatchReason::Similarity
    } else {
        MatchReason::Recent
    }
}

fn organization_match_score(name: &str, normalized_query: &str, query_lower: &str) -> f64 {
    if normalized_query.is_empty() {
        return 0.0;
    }

    let normalized_name = normalize_organization_name(name);
    if normalized_name.contains(normalized_query) || name.to_lowercase().contains(query_lower) {
        1.0
    } else {
        0.0
    }
}

fn hydrate_scored_notes(
    conn: &Connection,
    query: &str,
    scored: &mut HashMap<String, ScoredNote>,
) -> Result<(), String> {
    let mut notes = scored
        .values()
        .map(|item| item.note.clone())
        .collect::<Vec<_>>();
    note_repository::hydrate_notes(conn, &mut notes)?;
    let query_lower = query.to_lowercase();
    let normalized_query = normalize_organization_name(query);
    for note in notes {
        if let Some(item) = scored.get_mut(&note.id) {
            item.like_score =
                item.like_score
                    .max(if note.raw_text.to_lowercase().contains(&query_lower) {
                        1.0
                    } else {
                        0.0
                    });
            item.topic_score = item.topic_score.max(
                note.topic
                    .as_ref()
                    .map(|topic| {
                        organization_match_score(&topic.name, &normalized_query, &query_lower)
                    })
                    .unwrap_or(0.0),
            );
            item.tag_score = item.tag_score.max(
                note.tags
                    .iter()
                    .map(|tag| organization_match_score(&tag.name, &normalized_query, &query_lower))
                    .fold(0.0, f64::max),
            );
            item.note = note;
        }
    }
    Ok(())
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

fn local_today_start_utc() -> DateTime<Utc> {
    let local_now = Local::now();
    let local_midnight = local_now.date_naive().and_hms_opt(0, 0, 0).unwrap();
    local_midnight
        .and_local_timezone(Local)
        .earliest()
        .unwrap_or(local_now)
        .with_timezone(&Utc)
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
    use crate::core::tag_repository::{add_tag_to_note, create_tag};
    use crate::core::topic_repository::{create_topic, set_note_topic};
    use crate::db::run_migrations;
    use rusqlite::Connection;

    fn setup() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        run_migrations(&mut conn).unwrap();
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
                scope: None,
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
                scope: None,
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
                scope: None,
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
                scope: None,
            },
        )
        .unwrap();
        assert_eq!(results.len(), 1);
        assert!(!results[0].note.is_deleted);
    }

    #[test]
    fn include_deleted_defaults_to_trash_scope() {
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
                scope: None,
            },
        )
        .unwrap();
        assert_eq!(results.len(), 1);
        assert!(results[0].note.is_deleted);
    }

    #[test]
    fn search_scope_limits_results_before_ranking() {
        let mut conn = setup();
        let favorite = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "喂喂猫猫收藏灵感".to_string(),
                source: None,
            },
        )
        .unwrap();
        crate::core::note_repository::toggle_favorite(&conn, &favorite.id).unwrap();
        seed(&mut conn, &["喂喂猫猫普通灵感"]);

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "喂喂猫猫".to_string(),
                limit: None,
                include_deleted: None,
                scope: Some(NoteFilter::Favorite),
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert!(results[0].note.is_favorite);
    }

    #[test]
    fn search_matches_topic_names_with_topic_reason() {
        let mut conn = setup();
        let note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "这个纸条原文没有目标词".to_string(),
                source: None,
            },
        )
        .unwrap();
        let topic = create_topic(&conn, "视频").unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "视频".to_string(),
                limit: None,
                include_deleted: None,
                scope: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert_eq!(results[0].note.id, note.id);
        assert!(matches!(results[0].match_reason, MatchReason::TopicHit));
    }

    #[test]
    fn search_matches_tag_names_with_tag_reason() {
        let mut conn = setup();
        let note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "这个纸条原文没有目标词".to_string(),
                source: None,
            },
        )
        .unwrap();
        let tag = create_tag(&conn, "视频").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "视频".to_string(),
                limit: None,
                include_deleted: None,
                scope: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert_eq!(results[0].note.id, note.id);
        assert!(matches!(results[0].match_reason, MatchReason::TagHit));
    }

    #[test]
    fn raw_text_reason_wins_over_topic_and_tag_reasons() {
        let mut conn = setup();
        let note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "视频原文命中优先".to_string(),
                source: None,
            },
        )
        .unwrap();
        let tag = create_tag(&conn, "视频").unwrap();
        let topic = create_topic(&conn, "视频").unwrap();
        add_tag_to_note(&mut conn, &note.id, &tag.id).unwrap();
        set_note_topic(&mut conn, &note.id, Some(&topic.id)).unwrap();

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "视频".to_string(),
                limit: None,
                include_deleted: None,
                scope: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert!(matches!(results[0].match_reason, MatchReason::RawTextHit));
    }

    #[test]
    fn empty_query_respects_scope() {
        let mut conn = setup();
        seed(&mut conn, &["普通纸条"]);
        let favorite = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "收藏纸条".to_string(),
                source: None,
            },
        )
        .unwrap();
        crate::core::note_repository::toggle_favorite(&conn, &favorite.id).unwrap();

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "".to_string(),
                limit: None,
                include_deleted: None,
                scope: Some(NoteFilter::Favorite),
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert!(results[0].note.is_favorite);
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
                scope: None,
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
                scope: None,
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
                scope: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 2);
    }

    #[test]
    fn organization_search_keeps_the_correct_reason_beyond_the_recent_candidate_window() {
        let mut conn = setup();
        let old_note = create_note(
            &mut conn,
            CreateNoteInput {
                raw_text: "很早以前记录的普通纸条".to_string(),
                source: None,
            },
        )
        .unwrap();
        let tag = create_tag(&conn, "远期线索").unwrap();
        add_tag_to_note(&mut conn, &old_note.id, &tag.id).unwrap();
        for index in 0..1_000 {
            create_note(
                &mut conn,
                CreateNoteInput {
                    raw_text: format!("最近的普通纸条 {index}"),
                    source: None,
                },
            )
            .unwrap();
        }

        let results = search_notes(
            &conn,
            SearchNotesInput {
                query: "远期线索".to_string(),
                limit: None,
                include_deleted: None,
                scope: None,
            },
        )
        .unwrap();

        assert_eq!(results.len(), 1);
        assert_eq!(results[0].note.id, old_note.id);
        assert!(matches!(results[0].match_reason, MatchReason::TagHit));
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
                scope: None,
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
                scope: None,
            },
        )
        .unwrap();
        search_notes(
            &conn,
            SearchNotesInput {
                query: "".to_string(),
                limit: None,
                include_deleted: None,
                scope: None,
            },
        )
        .unwrap();

        let event_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM search_events", [], |row| row.get(0))
            .unwrap();
        assert_eq!(event_count, 2);
    }
}
