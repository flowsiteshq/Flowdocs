CREATE TABLE `kaiUsage` (
	`userId` int NOT NULL,
	`period` varchar(7) NOT NULL,
	`used` int NOT NULL DEFAULT 0,
	`lastRequest` timestamp,
	CONSTRAINT `kaiUsage_userId_period_pk` PRIMARY KEY(`userId`,`period`)
);
