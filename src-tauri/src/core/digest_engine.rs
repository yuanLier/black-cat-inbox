#![allow(dead_code)]

use super::note_repository::Note;

pub struct DigestOutput {
    pub summary: Option<String>,
    pub tags: Option<Vec<String>>,
    pub category: Option<String>,
}

pub trait DigestEngine {
    fn digest(&self, note: &Note) -> DigestOutput;
}

pub struct NoopDigestEngine;

impl DigestEngine for NoopDigestEngine {
    fn digest(&self, _note: &Note) -> DigestOutput {
        DigestOutput {
            summary: None,
            tags: None,
            category: None,
        }
    }
}
