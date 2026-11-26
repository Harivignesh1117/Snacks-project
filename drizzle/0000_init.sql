CREATE TABLE `menu_items` (
	`id` text PRIMARY KEY NOT NULL,
	`theater_id` text,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`price_paise` integer NOT NULL,
	`description` text,
	`image_url` text,
	`is_veg` integer DEFAULT true NOT NULL,
	`is_available` integer DEFAULT true NOT NULL,
	`prep_mins` integer,
	FOREIGN KEY (`theater_id`) REFERENCES `theaters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `menu_theater_idx` ON `menu_items` (`theater_id`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`menu_item_id` text NOT NULL,
	`name` text NOT NULL,
	`unit_price_paise` integer NOT NULL,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`menu_item_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`theater_id` text NOT NULL,
	`screen_id` text NOT NULL,
	`show_id` text NOT NULL,
	`seat` text NOT NULL,
	`customer_name` text NOT NULL,
	`customer_phone` text NOT NULL,
	`status` text DEFAULT 'PLACED' NOT NULL,
	`delivery_preference` text DEFAULT 'ASAP' NOT NULL,
	`payment_mode` text NOT NULL,
	`payment_status` text DEFAULT 'PENDING' NOT NULL,
	`instructions` text,
	`total_paise` integer NOT NULL,
	`item_count` integer NOT NULL,
	`otp` text NOT NULL,
	`access_key` text NOT NULL,
	`agent_id` text,
	`cancel_reason` text,
	`created_at` integer NOT NULL,
	`accepted_at` integer,
	`ready_at` integer,
	`picked_up_at` integer,
	`delivered_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`theater_id`) REFERENCES `theaters`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`screen_id`) REFERENCES `screens`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`show_id`) REFERENCES `shows`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`agent_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_theater_number_uq` ON `orders` (`theater_id`,`number`);--> statement-breakpoint
CREATE INDEX `orders_theater_status_idx` ON `orders` (`theater_id`,`status`);--> statement-breakpoint
CREATE INDEX `orders_phone_show_idx` ON `orders` (`customer_phone`,`show_id`);--> statement-breakpoint
CREATE TABLE `screens` (
	`id` text PRIMARY KEY NOT NULL,
	`theater_id` text NOT NULL,
	`name` text NOT NULL,
	`total_seats` integer,
	FOREIGN KEY (`theater_id`) REFERENCES `theaters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `screens_theater_idx` ON `screens` (`theater_id`);--> statement-breakpoint
CREATE TABLE `shows` (
	`id` text PRIMARY KEY NOT NULL,
	`screen_id` text NOT NULL,
	`movie_name` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`interval_at` integer,
	FOREIGN KEY (`screen_id`) REFERENCES `screens`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `shows_screen_time_idx` ON `shows` (`screen_id`,`starts_at`);--> statement-breakpoint
CREATE TABLE `staff` (
	`id` text PRIMARY KEY NOT NULL,
	`theater_id` text NOT NULL,
	`name` text NOT NULL,
	`username` text NOT NULL,
	`role` text NOT NULL,
	`pin_hash` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`theater_id`) REFERENCES `theaters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_username_uq` ON `staff` (`username`);--> statement-breakpoint
CREATE TABLE `theaters` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city` text,
	`address` text,
	`active` integer DEFAULT true NOT NULL
);
