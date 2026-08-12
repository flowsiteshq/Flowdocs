CREATE TABLE `notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`documentId` int,
	`category` enum('signing','document','workspace') NOT NULL,
	`title` varchar(255) NOT NULL,
	`detail` text NOT NULL,
	`destination` varchar(512),
	`isRead` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
