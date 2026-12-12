CREATE TABLE "notifications_sent" (
	"key" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_sent_state_valid" CHECK ("notifications_sent"."state" in ('low', 'critical', 'out', 'soon', 'expired'))
);
