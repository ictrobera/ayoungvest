import {
  limits,
  type ModerationAction,
  type ModerationCaseDetailDto,
  type ReportReason,
} from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { TriangleAlertIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { actOnCase } from '../api';

import { ReasonList } from '@/features/reports/components/ReportDialog';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { ToggleChip } from '@/shared/components/TagPicker';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// The action form on an open case (PP1.11-S08c; TRS-04; D-475, D-476, D-499, D-503): choose the
// action, then the fields it needs appear: the record's reason (≥ 5 characters), the exact reason
// (preselected with the one most reporters chose), a suspension's end (presets or a date), "also
// warn" with hide or remove, single reports marked abusive on a dismissal, and the reason for not
// following a suspension suggestion. One button naming the action; then back to the queue.

type CaseAction = Exclude<
  ModerationAction,
  'unsuspend_user' | 'close_listing' | 'archive_listing' | 'mark_checked'
>;
const CURATION_ACTIONS: readonly CaseAction[] = ['dismiss', 'hide_content', 'restore_content'];
const CONTENT_ACTIONS: readonly CaseAction[] = [
  'dismiss',
  'hide_content',
  'remove_content',
  'restore_content',
];
const OWNER_ACTIONS: readonly CaseAction[] = ['warn_user', 'suspend_user', 'ban_user'];
const ON_OWNER: readonly CaseAction[] = ['hide_content', 'remove_content', 'warn_user'];
const PRESETS = [1, 3, 7, 30, 90] as const;
const OTHER = 'other';
const DAY_MS = 86_400_000;
const MAX_DAYS = 365;
const MIN_REASON = 5;
const REASON_MAX = limits.moderation.actionReasonMax;
const OVERRIDE_MAX = limits.moderation.overrideReasonMax;
const CODE_PREFIX = 'act-code';
const REASON_HINT = 'act-reason-hint';

/** The reason most reporters chose (D-503). */
function mostReported(item: ModerationCaseDetailDto): ReportReason | null {
  const counts = new Map<ReportReason, number>();
  for (const r of item.reports) counts.set(r.reason, (counts.get(r.reason) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function ActionForm({ item }: { item: ModerationCaseDetailDto }) {
  const { t } = useTranslation(['admin', 'moderation', 'common', 'errors']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const actions =
    item.queue === 'curation'
      ? CURATION_ACTIONS
      : [
          ...CONTENT_ACTIONS.filter(
            (a) => a !== 'remove_content' || item.targetType !== 'opportunity',
          ),
          ...(item.owner ? OWNER_ACTIONS : []),
        ];
  const [action, setAction] = useState<CaseAction | null>(null);
  const [reason, setReason] = useState('');
  const [code, setCode] = useState<ReportReason | null>(() => mostReported(item));
  const [days, setDays] = useState<number | typeof OTHER>(7);
  const [date, setDate] = useState('');
  const [alsoWarn, setAlsoWarn] = useState(false);
  const [abusive, setAbusive] = useState<string[]>([]);
  const [override, setOverride] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [today] = useState(() => Date.now()); // the date field's range

  const suggest = item.suggestSuspension && action !== null && ON_OWNER.includes(action);
  const until = () => {
    if (days !== OTHER) return new Date(Date.now() + days * DAY_MS);
    if (!date) return null;
    const now = new Date();
    const end = new Date(`${date}T00:00:00`);
    end.setHours(now.getHours(), now.getMinutes(), 0, 0); // the same time of day (D-503)
    return end;
  };
  const ready =
    action !== null &&
    reason.trim().length >= MIN_REASON &&
    (action === 'dismiss' || code !== null) &&
    (action !== 'suspend_user' || days !== OTHER || date !== '') &&
    (!suggest || override.trim().length >= MIN_REASON);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!action || !ready) return;
    setProblem(null);
    setBusy(true);
    try {
      await actOnCase(item.id, {
        action,
        reason: reason.trim(),
        reasonCode: action === 'dismiss' ? null : code,
        until: action === 'suspend_user' ? until()!.toISOString() : null,
        alsoWarn: (action === 'hide_content' || action === 'remove_content') && alsoWarn,
        abusiveReportIds: action === 'dismiss' ? abusive : [],
        suggestionOverrideReason: suggest ? override.trim() : null,
      });
      await queryClient.invalidateQueries({ queryKey: keys.admin.all() });
      void showToast((toast) => toast.success(t('admin:moderation.form.done')));
      void navigate(
        item.queue === 'curation' ? '/admin/opportunities/reports' : '/admin/moderation',
      );
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-4 rounded-md border p-4"
    >
      <h2 className="text-lg font-semibold">{t('admin:moderation.form.title')}</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('admin:moderation.form.action')}</legend>
        <RadioGroup value={action ?? ''} onValueChange={(value) => setAction(value as CaseAction)}>
          {actions.map((a) => (
            <div key={a} className="flex items-center gap-3">
              <RadioGroupItem id={`act-${a}`} value={a} />
              <Label htmlFor={`act-${a}`}>{t(`admin:moderation.form.actions.${a}`)}</Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>

      {action && (
        <>
          {suggest && (
            <div
              role="status"
              className="flex flex-col gap-2 rounded-md border border-amber-500 p-3"
            >
              <p className="flex items-center gap-2 font-medium">
                <TriangleAlertIcon className="size-4" aria-hidden />
                {t('admin:moderation.form.suggestTitle', { count: item.warnings })}
              </p>
              <Label htmlFor="act-override">{t('admin:moderation.form.override')}</Label>
              <Textarea
                id="act-override"
                rows={2}
                maxLength={OVERRIDE_MAX}
                value={override}
                onChange={(event) => setOverride(event.target.value)}
              />
            </div>
          )}

          {action !== 'dismiss' && (
            <ReasonList value={code} onChange={setCode} idPrefix={CODE_PREFIX} />
          )}

          {action === 'suspend_user' && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">
                {t('admin:moderation.form.until')}
              </legend>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((d) => (
                  <ToggleChip key={d} pressed={days === d} onToggle={() => setDays(d)}>
                    {t('admin:moderation.form.days', { count: d })}
                  </ToggleChip>
                ))}
                <ToggleChip pressed={days === OTHER} onToggle={() => setDays(OTHER)}>
                  {t('admin:moderation.form.otherDate')}
                </ToggleChip>
              </div>
              {days === OTHER && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="act-date">{t('admin:moderation.form.endDate')}</Label>
                  <Input
                    id="act-date"
                    type="date"
                    min={isoDay(new Date(today + DAY_MS))}
                    max={isoDay(new Date(today + MAX_DAYS * DAY_MS))}
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className="w-auto"
                  />
                </div>
              )}
            </fieldset>
          )}

          {(action === 'hide_content' || action === 'remove_content') && item.owner && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="act-warn"
                checked={alsoWarn}
                onCheckedChange={(next) => setAlsoWarn(next === true)}
              />
              <Label htmlFor="act-warn">{t('admin:moderation.form.alsoWarn')}</Label>
            </div>
          )}

          {action === 'dismiss' && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">
                {t('admin:moderation.form.abusive')}
              </legend>
              {item.reports
                .filter((r) => r.status === 'pending')
                .map((r, i) => (
                  <div key={r.id} className="flex items-center gap-2">
                    <Checkbox
                      id={`act-abusive-${r.id}`}
                      checked={abusive.includes(r.id)}
                      onCheckedChange={(next) =>
                        setAbusive((list) =>
                          next === true ? [...list, r.id] : list.filter((x) => x !== r.id),
                        )
                      }
                    />
                    <Label htmlFor={`act-abusive-${r.id}`}>
                      {t('admin:moderation.form.reportN', {
                        n: i + 1,
                        reason: t(`moderation:reasons.${r.reason}.label`),
                      })}
                    </Label>
                  </div>
                ))}
            </fieldset>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="act-reason">{t('admin:moderation.form.reason')}</Label>
            <Textarea
              id="act-reason"
              rows={3}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              aria-describedby={REASON_HINT}
            />
            <p id={REASON_HINT} className="text-sm text-muted-foreground">
              {t('admin:moderation.form.reasonHint')}
            </p>
          </div>

          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <Button
            type="submit"
            variant={
              action === 'dismiss' || action === 'restore_content' ? 'default' : 'destructive'
            }
            disabled={busy || !ready}
            className="self-start"
          >
            {t(`admin:moderation.form.confirm.${action}`)}
          </Button>
        </>
      )}
    </form>
  );
}
