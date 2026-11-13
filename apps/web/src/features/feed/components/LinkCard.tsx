import { checkLink, type ContentLinkDto } from '@ayoungvest/shared';
import { Link2Icon, TriangleAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

// A link in a post (PP1.8-S14, NET-14): the full domain first, then the address, opening in a new
// tab with no access back to us and no ranking credit (`ugc`, `nofollow`). A domain written with
// letters from another alphabet (punycode) also shows its encoded form, so look-alikes stand out.

const REL = 'noopener noreferrer nofollow ugc';
const TARGET = '_blank';

export function LinkCard({ link }: { link: ContentLinkDto }) {
  const { t } = useTranslation(['feed']);
  const ascii = checkLink(link.url)?.asciiHost ?? link.host;
  return (
    <a
      href={link.url}
      rel={REL}
      target={TARGET}
      className="flex min-h-11 items-start gap-3 rounded-md border p-3 hover:bg-accent"
    >
      <Link2Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium break-all">{link.host}</span>
        <span className="text-sm break-all text-muted-foreground">{link.url}</span>
        {ascii !== link.host && (
          <span className="mt-1 flex items-center gap-1 text-sm text-destructive">
            <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
            {t('feed:post.otherAlphabet', { ascii })}
          </span>
        )}
        <span className="sr-only">{t('feed:post.opensNewTab')}</span>
      </span>
    </a>
  );
}
