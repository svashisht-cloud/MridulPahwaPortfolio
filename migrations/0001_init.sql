-- Initial schema. Apply locally with `npm run db:migrate:local`.
-- Timestamps are ISO-8601 text (UTC). JSON columns hold text that the data layer parses.

CREATE TABLE categories (
	id             TEXT PRIMARY KEY,
	slug           TEXT NOT NULL UNIQUE,
	name           TEXT NOT NULL,
	description    TEXT,
	cover_media_id TEXT,
	sort_order     INTEGER NOT NULL DEFAULT 0,
	created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE projects (
	id             TEXT PRIMARY KEY,
	slug           TEXT NOT NULL UNIQUE,
	title          TEXT NOT NULL,
	description    TEXT,
	category_id    TEXT REFERENCES categories(id) ON DELETE SET NULL,
	client         TEXT,
	credits        TEXT NOT NULL DEFAULT '[]', -- JSON: [{"label": "...", "url": "..."}]
	cover_media_id TEXT,
	status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
	sort_order     INTEGER NOT NULL DEFAULT 0,
	featured       INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
	home_order     INTEGER,
	shoot_date     TEXT,
	created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
	updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE media (
	id          TEXT PRIMARY KEY,
	project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
	kind        TEXT NOT NULL CHECK (kind IN ('image', 'youtube')),
	r2_key      TEXT,
	youtube_id  TEXT,
	width       INTEGER,
	height      INTEGER,
	blur_data   TEXT,
	alt         TEXT,
	title       TEXT,
	layout      TEXT NOT NULL DEFAULT 'auto' CHECK (layout IN ('auto', 'full')),
	sort_order  INTEGER NOT NULL DEFAULT 0,
	created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
	CHECK (kind <> 'image' OR (r2_key IS NOT NULL AND width > 0 AND height > 0)),
	CHECK (kind <> 'youtube' OR youtube_id IS NOT NULL)
);

-- Values are JSON. Keys: whatsapp, calendly_url, contact_email, socials, about.
CREATE TABLE settings (
	key   TEXT PRIMARY KEY,
	value TEXT NOT NULL
);

CREATE INDEX projects_status_order   ON projects(status, sort_order);
CREATE INDEX projects_featured_order ON projects(featured, home_order);
CREATE INDEX projects_category_order ON projects(category_id, sort_order);
CREATE INDEX media_project_order     ON media(project_id, sort_order);
CREATE INDEX categories_order        ON categories(sort_order);
