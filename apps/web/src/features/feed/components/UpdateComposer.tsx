import { projectUpdateSchema } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateActions } from '../hooks';
import { activeMentions, toBody, type Picked } from '../mention-text';

import { AddImageButton, ImageList, useImageUploads } from './ImageAttachments';
import { MENTIONS_PER_POST, MentionInput } from './MentionInput';

import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { errorMessage } from '@/shared/api/error-messages';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { showToast } from '@/shared/ui/toast';

// The update box on a project's progress log (PP1.8-S20, PRJ-08): for owners, admins and editors
// of a published project. Up to 3,000 characters with @mentions and up to 4 images; followers
// and the team see it in their feeds. What was typed stays on an error.

const POSTED = 'projects:updates.posted';
const REASONS = ['overItemCap', 'overDailyCap', 'notAllowed'] as const;

export function UpdateComposer({ projectId }: { projectId: string }) {
  const { t } = useTranslation(['projects', 'feed', 'profile', 'errors']);
  const { formatNumber } = useFormat();
  const baseId = useId();
  const { post } = useUpdateActions(projectId);
  const uploads = useImageUploads();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Picked[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const body = toBody(text, activeMentions(text, picked));

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    setNotes([]);
    const checked = projectUpdateSchema.safeParse({ body, mediaIds: uploads.mediaIds });
    if (!checked.success) {
      const code = checked.error.issues[0]!.message;
      setProblem(t(`profile:edit.errors.${code}`, { defaultValue: t('errors:VALIDATION_FAILED') }));
      return;
    }
    try {
      const { mentionsDowngraded: d } = await post.mutateAsync(checked.data);
      setText('');
      setPicked([]);
      uploads.clear();
      setNotes(
        REASONS.filter((r) => d[r] > 0).map((r) =>
          t(`feed:composer.downgraded.${r}`, { count: d[r], max: MENTIONS_PER_POST }),
        ),
      );
      void showToast((toast) => toast.success(t(POSTED)));
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void send(event)}
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <Label htmlFor={`${baseId}-text`}>{t('projects:updates.label')}</Label>
      <MentionInput
        id={`${baseId}-text`}
        value={text}
        onChange={setText}
        picked={picked}
        onPick={(person) => setPicked((list) => [...list, person])}
        describedBy={`${baseId}-count`}
        invalid={problem !== null}
        rows={3}
      />
      <p
        id={`${baseId}-count`}
        className={cn(
          'text-sm text-muted-foreground',
          body.length > limits.content.updateMax && 'text-destructive',
        )}
      >
        {t('feed:composer.counter', {
          used: formatNumber(body.length),
          max: formatNumber(limits.content.updateMax),
        })}
      </p>
      <ImageList uploads={uploads} />
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {notes.length > 0 && (
        <ul role="status" className="text-sm text-muted-foreground">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AddImageButton uploads={uploads} />
        <VerifyEmailPrompt>
          <Button type="submit" disabled={post.isPending || uploads.uploading}>
            {t('projects:postUpdate')}
          </Button>
        </VerifyEmailPrompt>
      </div>
    </form>
  );
}
