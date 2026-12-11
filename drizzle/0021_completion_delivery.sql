CREATE TABLE `completionEmails` (
	`documentId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`name` varchar(255) NOT NULL,
	`recipientId` int,
	`state` enum('queued','sent','failed') NOT NULL DEFAULT 'queued',
	`attempts` int NOT NULL DEFAULT 0,
	`nextAt` timestamp NOT NULL DEFAULT (now()),
	`sentAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `completionEmails_documentId_email_pk` PRIMARY KEY(`documentId`,`email`)
);
--> statement-breakpoint
CREATE TABLE `receivedAccessChallenges` (
	`email` varchar(320) NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`consumedAt` timestamp,
	`windowStartedAt` timestamp NOT NULL,
	`lastRequestedAt` timestamp NOT NULL,
	`requests` int NOT NULL DEFAULT 1,
	CONSTRAINT `receivedAccessChallenges_email` PRIMARY KEY(`email`),
	CONSTRAINT `receivedAccessChallenges_tokenHash_unique` UNIQUE(`tokenHash`)
);
