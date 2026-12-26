CREATE TABLE live_projects (
  id TEXT PRIMARY KEY NOT NULL,
  access_stamp TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE live_members (
  project TEXT NOT NULL REFERENCES live_projects(id),
  member TEXT NOT NULL REFERENCES researchers(owner),
  role TEXT NOT NULL CHECK(role IN ('owner','editor','commenter','viewer')),
  PRIMARY KEY (project, member)
);
--> statement-breakpoint
CREATE INDEX live_by_member ON live_members(member, project);
--> statement-breakpoint
CREATE TABLE live_versions (
  project TEXT NOT NULL REFERENCES live_projects(id),
  version INTEGER NOT NULL,
  object_id TEXT NOT NULL,
  actor TEXT NOT NULL REFERENCES researchers(owner),
  title TEXT NOT NULL,
  action TEXT NOT NULL,
  saved INTEGER NOT NULL,
  PRIMARY KEY (project, version)
);
--> statement-breakpoint
CREATE TABLE live_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL REFERENCES live_projects(id),
  actor TEXT NOT NULL REFERENCES researchers(owner),
  version INTEGER NOT NULL,
  experiment TEXT,
  message TEXT NOT NULL,
  created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX live_thread ON live_comments(project, id);
