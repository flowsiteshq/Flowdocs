CREATE TABLE `documentStudioDrafts` (
	`documentId` int NOT NULL,
	`ownerId` int NOT NULL,
	`body` text NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `documentStudioDrafts_documentId` PRIMARY KEY(`documentId`)
);
