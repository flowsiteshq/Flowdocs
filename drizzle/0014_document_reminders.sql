CREATE TABLE `documentReminders` (
	`documentId` int NOT NULL,
	`ownerId` int NOT NULL,
	`enabled` boolean NOT NULL DEFAULT false,
	`attempts` int NOT NULL DEFAULT 0,
	`nextAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `documentReminders_documentId` PRIMARY KEY(`documentId`)
);
