-- The house budget checks sum runs over the last 30 days and the last day (src/lib/db.ts). An index
-- on created_at keeps those windows cheap as the table grows. Safe to re-run; on a small table the
-- build is instant (use CREATE INDEX CONCURRENTLY by hand if runs ever holds millions of rows).
create index if not exists runs_created_at on runs (created_at);
