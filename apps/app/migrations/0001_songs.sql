CREATE TABLE `songs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`bpm` real NOT NULL,
	`visibility` text DEFAULT 'private' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`doc` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `songs_owner_updated_idx` ON `songs` (`owner_id`,`updated_at`);