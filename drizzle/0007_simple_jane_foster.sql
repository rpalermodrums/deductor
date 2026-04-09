CREATE TABLE `evaluation_results` (
	`id` text PRIMARY KEY NOT NULL,
	`claim_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`ruleset_version` text NOT NULL,
	`tax_year` integer NOT NULL,
	`jurisdiction` text NOT NULL,
	`category` text NOT NULL,
	`group_name` text NOT NULL,
	`deductible_percent` integer NOT NULL,
	`deductible_minor` integer NOT NULL,
	`rule_status` text NOT NULL,
	`effective_status` text NOT NULL,
	`explanation` text NOT NULL,
	`flags` text DEFAULT '[]' NOT NULL,
	`unresolved_facts` text DEFAULT '[]' NOT NULL,
	`evaluated_at` text DEFAULT (datetime('now')) NOT NULL
);
