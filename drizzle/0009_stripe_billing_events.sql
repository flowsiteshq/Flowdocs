CREATE TABLE `billingEvents` (
	`eventId` varchar(255) NOT NULL,
	`subscriptionId` varchar(255) NOT NULL,
	`userId` int NOT NULL,
	`eventType` varchar(100) NOT NULL,
	`eventCreatedAt` timestamp NOT NULL,
	`needsReview` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `billingEvents_eventId_subscriptionId_pk` PRIMARY KEY(`eventId`,`subscriptionId`)
);
