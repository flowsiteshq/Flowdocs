CREATE TABLE `workspacePreferences` (
	`userId` int NOT NULL,
	`workspaceName` varchar(80) NOT NULL DEFAULT 'Default workspace',
	`organizationName` varchar(120) NOT NULL DEFAULT '',
	`sendingPaused` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workspacePreferences_userId` PRIMARY KEY(`userId`)
);
