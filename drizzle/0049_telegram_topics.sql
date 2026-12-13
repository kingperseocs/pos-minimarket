CREATE TABLE "telegram_topics" (
	"key" text PRIMARY KEY NOT NULL,
	"thread_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
