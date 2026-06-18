#![allow(dead_code)]

pub trait JobQueue {
    fn enqueue(&self, _job_name: &str) {}
}

pub struct NoopJobQueue;

impl JobQueue for NoopJobQueue {}
