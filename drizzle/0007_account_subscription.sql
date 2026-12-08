CREATE TABLE `subscriptions` (
	`userId` int NOT NULL,
	`checkoutSessionId` varchar(255) NOT NULL,
	`stripeCustomerId` varchar(255),
	`stripeSubscriptionId` varchar(255),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscriptions_userId` PRIMARY KEY(`userId`),
	CONSTRAINT `subscriptions_checkoutSessionId_unique` UNIQUE(`checkoutSessionId`)
);
