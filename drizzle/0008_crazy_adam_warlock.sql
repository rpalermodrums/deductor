ALTER TABLE `gmail_accounts` ADD `encrypted_access_token` text;--> statement-breakpoint
ALTER TABLE `gmail_accounts` ADD `encrypted_refresh_token` text;--> statement-breakpoint
ALTER TABLE `gmail_accounts` ADD `token_expiry` text;