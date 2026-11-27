ALTER TABLE `orders` ADD `seat_verified` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `orders_show_seat_idx` ON `orders` (`show_id`,`seat`);