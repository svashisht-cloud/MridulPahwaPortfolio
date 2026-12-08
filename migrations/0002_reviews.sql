-- Customer reviews (sent through /review or /review/<code>, or typed in by the
-- admin) and the links Mridul sends customers. Reviews show on the site only
-- once approved. Emails are private: never rendered.

CREATE TABLE review_links (
	id TEXT PRIMARY KEY,
	code TEXT UNIQUE NOT NULL,
	project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
	label TEXT,
	active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
	created_at TEXT NOT NULL
);

CREATE TABLE reviews (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	email TEXT,
	event TEXT,
	city TEXT,
	rating INTEGER CHECK (rating BETWEEN 1 AND 5),
	body TEXT NOT NULL,
	project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
	status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'hidden')),
	featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
	sort_order INTEGER NOT NULL DEFAULT 0,
	consent INTEGER NOT NULL DEFAULT 0 CHECK (consent IN (0, 1)),
	source TEXT NOT NULL DEFAULT 'form' CHECK (source IN ('form', 'admin')),
	link_id TEXT REFERENCES review_links(id) ON DELETE SET NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE INDEX reviews_status_featured ON reviews (status, featured, sort_order);
CREATE INDEX reviews_project ON reviews (project_id, status);
