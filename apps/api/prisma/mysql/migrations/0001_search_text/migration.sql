-- PP1.14-Y3 (D-657): search text as TEXT (a project's member text is often longer than 191
-- characters), and the two FULLTEXT ngram indexes rebuilt without stopwords. MySQL fixes the
-- stopword list when an index is built; with the default list, every two-letter token that is an
-- English stopword ("an", "be", "is", ...) is left out, so "abe" or "hanna" find nothing. The
-- setting holds for this migration's session only. Any later rebuild of these indexes needs it too.
SET SESSION innodb_ft_enable_stopword = OFF;

ALTER TABLE `search_documents`
    DROP INDEX `search_documents_public_text_idx`,
    DROP INDEX `search_documents_member_text_idx`;

-- AlterTable
ALTER TABLE `search_documents` MODIFY `public_text` TEXT NOT NULL DEFAULT (''),
    MODIFY `member_text` TEXT NOT NULL DEFAULT ('');

-- InnoDB builds one FULLTEXT index per statement.
ALTER TABLE `search_documents` ADD FULLTEXT INDEX `search_documents_public_text_idx`(`public_text`) WITH PARSER ngram;
ALTER TABLE `search_documents` ADD FULLTEXT INDEX `search_documents_member_text_idx`(`member_text`) WITH PARSER ngram;
