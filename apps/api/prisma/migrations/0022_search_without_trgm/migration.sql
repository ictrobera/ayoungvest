-- PP1.14-Y8 (D-678): search no longer uses pg_trgm (Yegara's PostgreSQL has no contrib package);
-- the API counts trigrams itself. Databases created before this lose the two trigram indexes,
-- which nothing reads any more. The extension itself stays where it was installed (unused).
DROP INDEX IF EXISTS "search_documents_public_text_idx";
DROP INDEX IF EXISTS "search_documents_member_text_idx";
