import { commentSchema, type MentionsDowngradedDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { activeMentions, fromBody, toBody, type Picked } from '../mention-text';

import { MENTIONS_PER_POST, MentionInput } from './MentionInput';

import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { errorMessage } from '@/shared/api/error-messages';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';

// The comment box (PP1.8-S15, NET-07, UI-05, ACC-03): a new comment, a reply or an edit, up to
// 2,000 characters with @mentions. What was typed stays on an error; mentions the server didn't
// link are explained. Members whose email isn't confirmed see the verify prompt instead.

export const MODE = { comment: 'comment', reply: 'reply', edit: 'edit' } as const;
type Mode = keyof typeof MODE;
const LABEL: Record<Mode, string> = {
  comment: 'feed:comments.label',
  reply: 'feed:comments.replyLabel',
  edit: 'feed:comments.editLabel',
};
const SUBMIT: Record<Mode, string> = {
  comment: 'feed:comment',
  reply: 'feed:comments.reply',
  edit: 'common:actions.saveChanges',
};
const REASONS = ['overItemCap', 'overDailyCap', 'notAllowed'] as const;

export function CommentForm({
  mode,
  initial = '',
  onSend,
  onCancel,
}: {
  mode: Mode;
  /** The saved body when editing. */
  initial?: string;
  onSend: (body: string) => Promise<{ mentionsDowngraded: MentionsDowngradedDto }>;
  onCancel?: () => void;
}) {
  const { t } = useTranslation(['feed', 'profile', 'errors', 'common']);
  const { formatNumber } = useFormat();
  const baseId = useId();
  const [start] = useState(() => fromBody(initial));
  const [text, setText] = useState(start.text);
  const [picked, setPicked] = useState<Picked[]>(start.picked);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const body = toBody(text, activeMentions(text, picked));

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    setNotes([]);
    const checked = commentSchema.safeParse({ body });
    if (!checked.success) {
      const code = checked.error.issues[0]!.message;
      setProblem(t(`profile:edit.errors.${code}`, { defaultValue: t('errors:VALIDATION_FAILED') }));
      return;
    }
    setBusy(true);
    try {
      const { mentionsDowngraded: d } = await onSend(checked.data.body);
      setText('');
      setPicked([]);
      setNotes(
        REASONS.filter((r) => d[r] > 0).map((r) =>
          t(`feed:composer.downgraded.${r}`, { count: d[r], max: MENTIONS_PER_POST }),
        ),
      );
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={(event) => void send(event)} className="flex flex-col gap-2">
      <Label htmlFor={`${baseId}-text`}>{t(LABEL[mode])}</Label>
      <MentionInput
        id={`${baseId}-text`}
        value={text}
        onChange={setText}
        picked={picked}
        onPick={(person) => setPicked((list) => [...list, person])}
        describedBy={`${baseId}-count`}
        invalid={problem !== null}
        rows={2}
      />
      <p
        id={`${baseId}-count`}
        className={cn(
          'text-sm text-muted-foreground',
          body.length > limits.content.commentMax && 'text-destructive',
        )}
      >
        {t('feed:composer.counter', {
          used: formatNumber(body.length),
          max: formatNumber(limits.content.commentMax),
        })}
      </p>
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
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common:actions.cancel')}
          </Button>
        )}
        <VerifyEmailPrompt>
          <Button type="submit" disabled={busy}>
            {t(SUBMIT[mode])}
          </Button>
        </VerifyEmailPrompt>
      </div>
    </form>
  );
}
