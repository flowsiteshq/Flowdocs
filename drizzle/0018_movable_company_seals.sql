CREATE TABLE `documentSealLayouts` (
	`documentId` int NOT NULL,
	`ownerId` int NOT NULL,
	`baseKey` varchar(512) NOT NULL,
	`baseUrl` varchar(1024) NOT NULL,
	`brand` json NOT NULL,
	`placements` json NOT NULL,
	CONSTRAINT `documentSealLayouts_documentId` PRIMARY KEY(`documentId`)
);
