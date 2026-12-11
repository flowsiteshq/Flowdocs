CREATE TABLE IF NOT EXISTS `customerFeedback` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `userId` int NOT NULL,
  `category` enum('bug','feature','general') NOT NULL,
  `rating` int,
  `message` text NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `feedback_user` (`userId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `adminActivity` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `adminId` int NOT NULL,
  `customerId` int NOT NULL,
  `action` varchar(32) NOT NULL,
  `detail` text NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `activity_customer` (`customerId`)
);
