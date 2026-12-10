CREATE TABLE `kaiCreditJobs` (
	`userId` int NOT NULL,
	`workflowId` varchar(36) NOT NULL,
	`mode` enum('draft','review','help') NOT NULL,
	`output` text,
	`revisions` int NOT NULL DEFAULT 0,
	`completedAt` timestamp,
	CONSTRAINT `kaiCreditJobs_userId_workflowId_pk` PRIMARY KEY(`userId`,`workflowId`)
);
--> statement-breakpoint
CREATE TABLE `kaiCreditUsage` (
	`userId` int NOT NULL,
	`period` varchar(7) NOT NULL,
	`used` int NOT NULL DEFAULT 0,
	`requests` int NOT NULL DEFAULT 0,
	`lastRequest` timestamp,
	`lockId` varchar(36),
	`lockUntil` timestamp,
	CONSTRAINT `kaiCreditUsage_userId_period_pk` PRIMARY KEY(`userId`,`period`)
);
