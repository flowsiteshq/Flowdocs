ALTER TABLE `documents` ADD `draftSigners` json;
--> statement-breakpoint
ALTER TABLE `documentFields` ADD `draftSignerOrder` int;
