CREATE TABLE `rooms` (
	`screen` text PRIMARY KEY NOT NULL,
	`invite` text,
	`token` text,
	`code` text,
	`expires` integer NOT NULL,
	`state` text,
	`rev` text,
	`seen` integer DEFAULT 0 NOT NULL,
	`cmd` text,
	`sent` integer,
	`ack` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invite_idx` ON `rooms` (`invite`);--> statement-breakpoint
CREATE UNIQUE INDEX `token_idx` ON `rooms` (`token`);