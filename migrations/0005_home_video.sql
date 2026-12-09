-- The home page video (the `home_video` setting) joins the site's files that
-- cleanup must keep: its MP4 and its still frame (poster) count as referenced
-- while the setting names them, and a replaced or removed one is queued like a
-- replaced About photo. No table or row changes: only the view of site files
-- and the two settings guards are redefined, now also watching `home_video`.
--
-- referenced_photo_keys reads site_photo_keys by name, so it picks up the new
-- definition without being recreated.

DROP TRIGGER IF EXISTS check_updated_site_photos;
DROP TRIGGER IF EXISTS check_inserted_site_photos;
DROP VIEW IF EXISTS site_photo_keys;

CREATE VIEW site_photo_keys AS
    SELECT json_extract(j.value, '$.logo.r2Key') AS r2_key
    FROM settings s, json_each(CASE WHEN json_valid(s.value) THEN s.value END, '$.items') j
    WHERE s.key = 'trusted' AND j.type = 'object'
    UNION ALL
    SELECT json_extract(CASE WHEN json_valid(value) THEN value END, '$.r2Key')
    FROM settings WHERE key = 'about_photo'
    UNION ALL
    SELECT json_extract(CASE WHEN json_valid(value) THEN value END, '$.video.r2Key')
    FROM settings WHERE key = 'home_video'
    UNION ALL
    SELECT json_extract(CASE WHEN json_valid(value) THEN value END, '$.poster.r2Key')
    FROM settings WHERE key = 'home_video';

CREATE TRIGGER check_updated_site_photos AFTER UPDATE OF value ON settings
WHEN NEW.key IN ('about_photo', 'trusted', 'home_video')
BEGIN
    SELECT RAISE(ABORT, 'Photo has expired') FROM site_photo_keys s
    JOIN media_cleanup q ON q.r2_key = s.r2_key WHERE q.state <> 'waiting' LIMIT 1;
END;

CREATE TRIGGER check_inserted_site_photos AFTER INSERT ON settings
WHEN NEW.key IN ('about_photo', 'trusted', 'home_video')
BEGIN
    SELECT RAISE(ABORT, 'Photo has expired') FROM site_photo_keys s
    JOIN media_cleanup q ON q.r2_key = s.r2_key WHERE q.state <> 'waiting' LIMIT 1;
END;
