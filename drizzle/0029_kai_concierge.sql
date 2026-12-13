CREATE TABLE `kaiConciergeSessions` (
  `id` varchar(36) NOT NULL,
  `ownerId` int NOT NULL,
  `actorId` int NOT NULL,
  `workflowId` varchar(36) NOT NULL,
  `mode` enum('draft','review','help') NOT NULL DEFAULT 'draft',
  `version` int NOT NULL DEFAULT 0,
  `documentId` int,
  `data` json NOT NULL,
  `status` enum('collecting','draft','prepared','working','error') NOT NULL DEFAULT 'collecting',
  `lastError` text,
  `lastTurnId` varchar(36),
  `lockId` varchar(36),
  `lockUntil` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `kai_concierge_actor_workflow` (`ownerId`,`actorId`,`workflowId`),
  KEY `kai_concierge_recent` (`ownerId`,`actorId`,`updatedAt`),
  KEY `kai_concierge_document` (`ownerId`,`actorId`,`documentId`)
);
--> statement-breakpoint
CREATE TABLE `kaiConciergeTurns` (
  `sessionId` varchar(36) NOT NULL,
  `turnId` varchar(36) NOT NULL,
  `requestHash` varchar(64) NOT NULL,
  `baseOutputHash` varchar(64) NOT NULL,
  `status` enum('working','completed','failed') NOT NULL DEFAULT 'working',
  `reply` mediumtext,
  `kind` varchar(32),
  `error` text,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`sessionId`,`turnId`)
);
