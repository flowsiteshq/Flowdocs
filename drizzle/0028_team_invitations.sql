ALTER TABLE `teamMembers`
  ADD COLUMN `userId` int,
  ADD COLUMN `inviteTokenHash` varchar(64),
  ADD COLUMN `inviteExpiresAt` timestamp NULL,
  ADD COLUMN `invitedAt` timestamp NULL,
  ADD COLUMN `acceptedAt` timestamp NULL,
  ADD COLUMN `revokedAt` timestamp NULL,
  ADD COLUMN `deliveryStatus` enum('pending','sent','failed','manual') NOT NULL DEFAULT 'manual';
--> statement-breakpoint
CREATE INDEX `team_membership_lookup` ON `teamMembers` (`ownerId`, `userId`, `inviteStatus`);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_invite_token_hash` ON `teamMembers` (`inviteTokenHash`);
