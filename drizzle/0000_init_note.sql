CREATE TABLE "note" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "note_has_content" CHECK (
    "note"."title" ~ '[^[:space:]]'
    or (jsonb_typeof("note"."items") = 'array' and "note"."items" <> '[]'::jsonb)
  )
);
