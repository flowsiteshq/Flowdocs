CREATE TABLE `ownerCredentials` (
	`userId` int NOT NULL,
	`passwordHash` varchar(255) NOT NULL,
	CONSTRAINT `ownerCredentials_userId` PRIMARY KEY(`userId`)
);
