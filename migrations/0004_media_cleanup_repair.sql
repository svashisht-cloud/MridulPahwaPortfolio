-- Brings media_cleanup and its triggers to the design in 0003_media_cleanup.sql.
--
-- The remote D1 had an earlier draft of 0003 applied (no `lease` column, no
-- 'removed' state, a delete trigger without the reference check). D1 tracks
-- migrations by file name, so the edited 0003 never ran there. This migration
-- rebuilds instead of ALTERing, so it gives the same result on that draft and
-- on databases that already have the final 0003 (local, tests, fresh).
--
-- Queued rows are kept (r2_key, state, due_at). A lease is only a running
-- drain's claim; dropping it just lets the next drain claim the row again.

-- Every trigger that names media_cleanup goes first, so the rename below never
-- has to rewrite or re-check one of them.
DROP TRIGGER IF EXISTS queue_deleted_photo;
DROP TRIGGER IF EXISTS check_photo_cleanup;
DROP TRIGGER IF EXISTS check_updated_site_photos;
DROP TRIGGER IF EXISTS check_inserted_site_photos;

CREATE TABLE media_cleanup_new (
    r2_key TEXT PRIMARY KEY,
    state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'removed', 'deleting', 'retired')),
    lease TEXT,
    due_at INTEGER NOT NULL
);
INSERT INTO media_cleanup_new (r2_key, state, due_at) SELECT r2_key, state, due_at FROM media_cleanup;
DROP TABLE media_cleanup;
ALTER TABLE media_cleanup_new RENAME TO media_cleanup;

CREATE INDEX media_cleanup_due ON media_cleanup(due_at) WHERE state <> 'retired';
CREATE INDEX media_cleanup_lease ON media_cleanup(lease) WHERE lease IS NOT NULL;

CREATE TRIGGER queue_deleted_photo AFTER DELETE ON media
WHEN OLD.r2_key IS NOT NULL AND NOT EXISTS (SELECT 1 FROM referenced_photo_keys WHERE r2_key = OLD.r2_key)
BEGIN
    INSERT INTO media_cleanup (r2_key, state, due_at) VALUES (OLD.r2_key, 'removed', unixepoch())
    ON CONFLICT(r2_key) DO UPDATE SET state = 'removed', due_at = excluded.due_at WHERE state = 'waiting';
END;

CREATE TRIGGER check_photo_cleanup BEFORE INSERT ON media
WHEN EXISTS (SELECT 1 FROM media_cleanup WHERE r2_key = NEW.r2_key AND state <> 'waiting')
BEGIN
    SELECT RAISE(ABORT, 'Photo has expired');
END;

CREATE TRIGGER check_updated_site_photos AFTER UPDATE OF value ON settings
WHEN NEW.key IN ('about_photo', 'trusted')
BEGIN
    SELECT RAISE(ABORT, 'Photo has expired') FROM site_photo_keys s
    JOIN media_cleanup q ON q.r2_key = s.r2_key WHERE q.state <> 'waiting' LIMIT 1;
END;

CREATE TRIGGER check_inserted_site_photos AFTER INSERT ON settings
WHEN NEW.key IN ('about_photo', 'trusted')
BEGIN
    SELECT RAISE(ABORT, 'Photo has expired') FROM site_photo_keys s
    JOIN media_cleanup q ON q.r2_key = s.r2_key WHERE q.state <> 'waiting' LIMIT 1;
END;
