CREATE TABLE IF NOT EXISTS `welcomeEmails` (
  `userId` int NOT NULL PRIMARY KEY,
  `email` varchar(320) NOT NULL,
  `name` varchar(255) NOT NULL,
  `state` enum('queued','sent','failed') NOT NULL DEFAULT 'queued',
  `attempts` int NOT NULL DEFAULT 0,
  `nextAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sentAt` timestamp,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `welcome_due` (`state`, `nextAt`)
);
