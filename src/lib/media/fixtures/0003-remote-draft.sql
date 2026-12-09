-- Test fixture: what the remote D1 got from an early draft of 0003_media_cleanup.sql,
-- read from its sqlite_master on 2026-12-09. Used only by cleanup-migration.test.ts
-- to prove 0004 repairs it. Never applied anywhere.
CREATE TABLE media_cleanup (
    r2_key TEXT PRIMARY KEY,
    state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'deleting', 'retired')),
    due_at INTEGER NOT NULL
);

CREATE INDEX media_cleanup_due ON media_cleanup(due_at) WHERE state <> 'retired';

CREATE INDEX media_storage_key ON media(r2_key) WHERE r2_key IS NOT NULL;

CREATE VIEW site_photo_keys AS
    SELECT json_extract(j.value, '$.logo.r2Key') AS r2_key
    FROM settings s, json_each(CASE WHEN json_valid(s.value) THEN s.value END, '$.items') j
    WHERE s.key = 'trusted' AND j.type = 'object'
    UNION ALL
    SELECT json_extract(CASE WHEN json_valid(value) THEN value END, '$.r2Key')
    FROM settings WHERE key = 'about_photo';

CREATE VIEW referenced_photo_keys AS
    SELECT r2_key FROM media WHERE r2_key IS NOT NULL
    UNION ALL SELECT r2_key FROM site_photo_keys
    UNION ALL SELECT 'photos/site/mridul.jpg';

CREATE TRIGGER check_inserted_site_photos AFTER INSERT ON settings
WHEN NEW.key IN ('about_photo', 'trusted')
BEGIN
    SELECT RAISE(ABORT, 'Photo has expired') FROM site_photo_keys s
    JOIN media_cleanup q ON q.r2_key = s.r2_key WHERE q.state <> 'waiting' LIMIT 1;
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

CREATE TRIGGER queue_deleted_photo AFTER DELETE ON media
WHEN OLD.r2_key IS NOT NULL
BEGIN
    INSERT INTO media_cleanup (r2_key, due_at) VALUES (OLD.r2_key, unixepoch())
    ON CONFLICT(r2_key) DO UPDATE SET due_at = excluded.due_at WHERE state = 'waiting';
END;

