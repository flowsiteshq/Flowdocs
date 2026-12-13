CREATE TABLE IF NOT EXISTS `waiverPortals` (
 `ownerId` int NOT NULL PRIMARY KEY,
 `slug` varchar(48) NOT NULL UNIQUE,
 `config` json NOT NULL,
 `revision` int NOT NULL DEFAULT 1,
 `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
--> statement-breakpoint
ALTER TABLE `waiverForms` ADD COLUMN `signerPolicy` enum('either','self','guardian') NOT NULL DEFAULT 'either';
