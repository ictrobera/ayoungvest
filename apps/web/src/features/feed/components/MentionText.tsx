import { FORMER_MEMBER_ID, parseMentions, renderSegments } from '@ayoungvest/shared';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { profilePath } from '@/features/profile/resolve-param';

// Text with mentions (PP1.8-S14, S15): each mention the server kept links to the profile (it
// already turned the others into plain text). A deleted person's mention reads "@Former member"
// without a link (PP1.12-S02c2, D-529). Line breaks are kept.

/** The pieces, keyed by where each starts in the text. */
function keyedSegments(body: string) {
  const ids = new Set(parseMentions(body).map((m) => m.id));
  let at = 0;
  return renderSegments(body, ids).map((segment) => {
    const key = at;
    at += segment.kind === 'text' ? segment.text.length : segment.name.length + 1;
    return { ...segment, key };
  });
}

export function MentionText({ body }: { body: string }) {
  const { t } = useTranslation('common');
  const segments = useMemo(() => keyedSegments(body), [body]);
  return (
    <p className="break-words whitespace-pre-wrap">
      {segments.map((segment) =>
        segment.kind === 'text' ? (
          <span key={segment.key}>{segment.text}</span>
        ) : segment.id === FORMER_MEMBER_ID ? (
          <span key={segment.key}>{t('common:person.formerMemberMention')}</span>
        ) : (
          <Link
            key={segment.key}
            to={profilePath(segment.id)}
            className="font-medium text-primary hover:underline"
          >
            @{segment.name}
          </Link>
        ),
      )}
    </p>
  );
}
