ALTER TABLE live_alerts ADD COLUMN event TEXT;
--> statement-breakpoint
ALTER TABLE live_alerts ADD COLUMN inbox INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE INDEX live_event ON live_alerts(event);
--> statement-breakpoint
CREATE TABLE live_preferences (
  project TEXT NOT NULL,
  member TEXT NOT NULL,
  app INTEGER NOT NULL,
  email INTEGER NOT NULL,
  push INTEGER NOT NULL,
  address TEXT,
  PRIMARY KEY(project,member),
  FOREIGN KEY(project,member) REFERENCES live_members(project,member) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE live_push_key (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  object_id TEXT NOT NULL,
  public_key TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE live_devices (
  endpoint TEXT PRIMARY KEY,
  member TEXT NOT NULL REFERENCES researchers(owner),
  registered INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX live_browsers ON live_devices(member);
--> statement-breakpoint
CREATE TABLE live_delivery (
  project TEXT NOT NULL,
  member TEXT NOT NULL,
  kind TEXT NOT NULL,
  channel TEXT NOT NULL,
  alert INTEGER NOT NULL REFERENCES live_alerts(id) ON DELETE CASCADE,
  due INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  cooldown INTEGER NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'queued',
  PRIMARY KEY(project,member,kind,channel),
  FOREIGN KEY(project,member) REFERENCES live_members(project,member) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX live_ready ON live_delivery(due);

--> statement-breakpoint
CREATE INDEX live_claim ON live_delivery(alert,channel);
