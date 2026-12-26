ALTER TABLE live_comments ADD COLUMN parent INTEGER REFERENCES live_comments(id);
--> statement-breakpoint
ALTER TABLE live_comments ADD COLUMN root INTEGER REFERENCES live_comments(id);
--> statement-breakpoint
ALTER TABLE live_comments ADD COLUMN event_key TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX live_comment_event ON live_comments(event_key);
--> statement-breakpoint
CREATE INDEX live_replies ON live_comments(project,root,id);
--> statement-breakpoint
CREATE TABLE live_presence (
  project TEXT NOT NULL,
  member TEXT NOT NULL,
  session TEXT NOT NULL,
  editing TEXT,
  touched INTEGER NOT NULL,
  PRIMARY KEY(project,member,session),
  FOREIGN KEY(project,member) REFERENCES live_members(project,member) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX live_recent ON live_presence(project,touched);
--> statement-breakpoint
CREATE TABLE live_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL,
  recipient TEXT NOT NULL,
  actor TEXT NOT NULL REFERENCES researchers(owner),
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  version INTEGER NOT NULL,
  comment_id INTEGER REFERENCES live_comments(id),
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY(project,recipient) REFERENCES live_members(project,member) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX live_inbox ON live_alerts(recipient,seen,id);
--> statement-breakpoint
CREATE INDEX live_activity ON live_alerts(recipient,id);
