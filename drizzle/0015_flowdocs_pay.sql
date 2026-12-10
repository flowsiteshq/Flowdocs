CREATE TABLE `payEvents` (
	`eventId` varchar(255) NOT NULL,
	`documentId` int NOT NULL,
	`eventType` varchar(100) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payEvents_eventId` PRIMARY KEY(`eventId`)
);
--> statement-breakpoint
CREATE TABLE `payMerchants` (
	`ownerId` int NOT NULL,
	`stripeAccountId` varchar(255) NOT NULL,
	`mode` enum('test') NOT NULL DEFAULT 'test',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payMerchants_ownerId` PRIMARY KEY(`ownerId`),
	CONSTRAINT `payMerchants_stripeAccountId_unique` UNIQUE(`stripeAccountId`)
);
--> statement-breakpoint
CREATE TABLE `payRequests` (
	`documentId` int NOT NULL,
	`ownerId` int NOT NULL,
	`payerEmail` varchar(320) NOT NULL,
	`items` json NOT NULL,
	`amount` int NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'usd',
	`enabled` boolean NOT NULL DEFAULT false,
	`stripeAccountId` varchar(255),
	`status` enum('unpaid','processing','paid','failed','partially_refunded','refunded','disputed') NOT NULL DEFAULT 'unpaid',
	`checkoutSessionId` varchar(255),
	`paymentIntentId` varchar(255),
	`checkoutAttempt` int NOT NULL DEFAULT 0,
	`paidAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `payRequests_documentId` PRIMARY KEY(`documentId`),
	CONSTRAINT `payRequests_checkoutSessionId_unique` UNIQUE(`checkoutSessionId`),
	CONSTRAINT `payRequests_paymentIntentId_unique` UNIQUE(`paymentIntentId`)
);
