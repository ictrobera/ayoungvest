import { editPostSchema, POST_CATEGORIES, type PostDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useChangePost } from '../hooks';
import { activeMentions, fromBody, toBody, type Picked } from '../mention-text';

import { MentionInput } from './MentionInput';

import { errorMessage } from '@/shared/api/error-messages';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';
import { showToast } from '@/shared/ui/toast';

// Editing a post (PP1.8-S14, NET-05, UI-05): the text (with its mentions) and the category; links
// and images stay as they are. The earlier version is kept for moderators, and the post shows
// "Edited". What was typed stays on an error.

const SAVED = 'feed:post.saved';

export function EditPostDialog({ post, onClose }: { post: PostDto; onClose: () => void }) {
  const { t } = useTranslation(['feed', 'vocab', 'profile', 'errors', 'common']);
  const { formatNumber } = useFormat();
  const baseId = useId();
  const { edit } = useChangePost();
  const [start] = useState(() => fromBody(post.body));
  const [text, setText] = useState(start.text);
  const [picked, setPicked] = useState<Picked[]>(start.picked);
  const [category, setCategory] = useState(post.category);
  const [problem, setProblem] = useState<string | null>(null);
  const body = toBody(text, activeMentions(text, picked));

  const save = async () => {
    setProblem(null);
    const checked = editPostSchema.safeParse({ body, category });
    if (!checked.success) {
      const code = checked.error.issues[0]!.message;
      setProblem(t(`profile:edit.errors.${code}`, { defaultValue: t('errors:VALIDATION_FAILED') }));
      return;
    }
    try {
      await edit.mutateAsync({ id: post.id, body: checked.data.body!, category });
      void showToast((toast) => toast.success(t(SAVED)));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('feed:post.editTitle')}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${baseId}-text`}>{t('feed:composer.textLabel')}</Label>
          <MentionInput
            id={`${baseId}-text`}
            value={text}
            onChange={setText}
            picked={picked}
            onPick={(person) => setPicked((list) => [...list, person])}
            describedBy={`${baseId}-count`}
          />
          <p
            id={`${baseId}-count`}
            className={cn(
              'text-sm text-muted-foreground',
              body.length > limits.content.postMax && 'text-destructive',
            )}
          >
            {t('feed:composer.counter', {
              used: formatNumber(body.length),
              max: formatNumber(limits.content.postMax),
            })}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${baseId}-category`}>{t('feed:composer.category')}</Label>
          <select
            id={`${baseId}-category`}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={cn(SELECT_TRIGGER_CLASS, 'w-full bg-background')}
          >
            {POST_CATEGORIES.map((code) => (
              <option key={code} value={code}>
                {t(`vocab:postCategories.${code}`)}
              </option>
            ))}
          </select>
        </div>
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="button" disabled={edit.isPending} onClick={() => void save()}>
            {t('common:actions.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
