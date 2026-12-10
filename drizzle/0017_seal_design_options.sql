ALTER TABLE `workspaceBrandKits` MODIFY COLUMN `color` enum('navy','blue','gold','black','teal','red') NOT NULL DEFAULT 'navy';--> statement-breakpoint
ALTER TABLE `workspaceBrandKits` MODIFY COLUMN `style` enum('round','square','stamp') NOT NULL DEFAULT 'round';--> statement-breakpoint
ALTER TABLE `workspaceBrandKits` ADD `establishedYear` varchar(4) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `workspaceBrandKits` ADD `curvedText` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `workspaceBrandKits` ADD `border` enum('double','single','braided','scalloped') DEFAULT 'double' NOT NULL;--> statement-breakpoint
ALTER TABLE `workspaceBrandKits` ADD `sealCenter` enum('monogram','logo') DEFAULT 'monogram' NOT NULL;