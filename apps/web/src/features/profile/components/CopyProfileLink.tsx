import { LinkIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { profilePath } from '../resolve-param';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { showToast } from '@/shared/ui/toast';

// "Copy profile link" on your own profile (PP1.3-S11, D-g). Without clipboard access (an old
// browser, or permission refused) the link is shown in a field, selected, to copy by hand.

export function CopyProfileLink({ userId }: { userId: string }) {
  const { t } = useTranslation(['profile']);
  const [fallback, setFallback] = useState(false);
  const url = new URL(profilePath(userId), window.location.origin).href;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      void showToast((toast) => toast.success(t('profile:page.copied')));
    } catch {
      setFallback(true);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <Button type="button" variant="outline" onClick={() => void copy()}>
        <LinkIcon aria-hidden />
        {t('profile:page.copyLink')}
      </Button>
      {fallback && (
        <Input
          readOnly
          value={url}
          aria-label={t('profile:page.linkField')}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          className="w-72 max-w-full"
        />
      )}
    </div>
  );
}
