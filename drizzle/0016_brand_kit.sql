CREATE TABLE `workspaceBrandKits` (
	`userId` int NOT NULL,
	`companyName` varchar(60) NOT NULL DEFAULT '',
	`monogram` varchar(4) NOT NULL DEFAULT '',
	`color` enum('navy','blue','gold','black','teal') NOT NULL DEFAULT 'navy',
	`style` enum('round','square') NOT NULL DEFAULT 'round',
	`showLogo` boolean NOT NULL DEFAULT false,
	`showSeal` boolean NOT NULL DEFAULT false,
	`logo` mediumtext,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workspaceBrandKits_userId` PRIMARY KEY(`userId`)
);
