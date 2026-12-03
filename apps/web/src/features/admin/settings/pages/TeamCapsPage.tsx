import type { TeamCapStatus } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { putTeamCap, useTeamCap } from '../api';
import { SettingsTabs } from '../components/SettingsTabs';
import { projectIdFrom } from '../project-ref';

import { projectPath } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Admin → Settings → Team caps (PP1.13-S05b; ADM-01, TRS-06; P1.7 A-8; D-582 answer 4, D-584): find
// a project by its link or ID (kept in the URL), see its cap and what counts towards it, and set
// its own cap or go back to the default, with a reason for the audit log. A cap below the team's
// size is allowed: nobody is removed, nobody new joins until there's room.

const PARAM = 'project';
const SKELETON = 'card';
const NOT_FOUND = 404;
const CAP_MIN = 1;
const CAP_MAX = 1000;
const REASON_MIN = 5;
const REASON_MAX = 500;
const MODES = ['default', 'custom'] as const;
type Mode = (typeof MODES)[number];

export function TeamCapsPage() {
  const { t } = useTranslation(['admin', 'errors']);
  const inputId = useId();
  const [params, setParams] = useSearchParams();
  const asked = params.get(PARAM) ?? '';
  const projectId = projectIdFrom(asked);
  const [input, setInput] = useState(asked);
  const [invalid, setInvalid] = useState(false);
  const query = useTeamCap(projectId);
  const notFound = isApiError(query.error) && query.error.status === NOT_FOUND;

  const find = (event: FormEvent) => {
    event.preventDefault();
    const id = projectIdFrom(input);
    setInvalid(id === null);
    if (id) setParams({ [PARAM]: id });
  };

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageMeta title={t('admin:teamCaps.title')} />
      <SettingsTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{t('admin:teamCaps.title')}</h1>
      <p className="text-muted-foreground">{t('admin:teamCaps.intro')}</p>
      <form onSubmit={find} className="flex flex-col gap-1">
        <Label htmlFor={inputId}>{t('admin:teamCaps.find.label')}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={inputId}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="min-w-0 flex-1 basis-64"
            aria-invalid={invalid}
            aria-describedby={invalid ? `${inputId}-error` : undefined}
          />
          <Button type="submit">{t('admin:teamCaps.find.button')}</Button>
        </div>
        {invalid && (
          <p id={`${inputId}-error`} role="alert" className="text-sm text-destructive">
            {t('admin:teamCaps.find.invalid')}
          </p>
        )}
      </form>
      {projectId &&
        (notFound ? (
          <p role="alert" className="text-sm text-destructive">
            {t('errors:PROJECT_NOT_FOUND')}
          </p>
        ) : (
          <QueryBoundary query={query} skeleton={SKELETON}>
            {(status) => (
              <TeamCapCard key={`${status.projectId}:${status.override}`} status={status} />
            )}
          </QueryBoundary>
        ))}
    </section>
  );
}

function TeamCapCard({ status }: { status: TeamCapStatus }) {
  const { t } = useTranslation(['admin', 'projects', 'errors']);
  const queryClient = useQueryClient();
  const capId = useId();
  const reasonId = useId();
  const [mode, setMode] = useState<Mode>(status.override === null ? 'default' : 'custom');
  const [cap, setCap] = useState(String(status.override ?? status.defaultCap));
  const [reason, setReason] = useState('');
  const [capProblem, setCapProblem] = useState(false);
  const [reasonProblem, setReasonProblem] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const size = status.members + status.pendingInvitations;
  const newCap = mode === 'default' ? status.defaultCap : Number(cap);
  const capValid = Number.isInteger(newCap) && newCap >= CAP_MIN && newCap <= CAP_MAX;

  const save = async () => {
    const reasonValid = reason.trim().length >= REASON_MIN;
    setCapProblem(!capValid);
    setReasonProblem(!reasonValid);
    setFailure(null);
    if (!capValid || !reasonValid) return;
    setBusy(true);
    try {
      await putTeamCap(status.projectId, mode === 'default' ? null : newCap, reason.trim());
      setReason('');
      void showToast((toast) => toast.success(t('admin:teamCaps.saved')));
      await queryClient.invalidateQueries({ queryKey: keys.admin.teamCap(status.projectId) });
    } catch (error) {
      const { key, values } = errorMessage(error);
      setFailure(t(key, values ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-md border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold break-words">{status.title}</h2>
        <Link to={projectPath(status.projectId)} className="text-sm underline underline-offset-4">
          {t('admin:teamCaps.open')}
        </Link>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{t('admin:teamCaps.status')}</dt>
        <dd>{t(`projects:status.${status.status}`)}</dd>
        <dt className="text-muted-foreground">{t('admin:teamCaps.current')}</dt>
        <dd>
          {status.cap}{' '}
          <span className="text-muted-foreground">
            {status.override === null ? t('admin:teamCaps.default') : t('admin:teamCaps.own')}
          </span>
        </dd>
        <dt className="text-muted-foreground">{t('admin:teamCaps.members')}</dt>
        <dd>{status.members}</dd>
        <dt className="text-muted-foreground">{t('admin:teamCaps.invitations')}</dt>
        <dd>{status.pendingInvitations}</dd>
      </dl>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{t('admin:teamCaps.form.legend')}</legend>
        <RadioGroup
          value={mode}
          onValueChange={(v) => setMode(v as Mode)}
          className="flex flex-col gap-2"
        >
          {MODES.map((m) => (
            <div key={m} className="flex min-h-11 items-center gap-3">
              <RadioGroupItem id={`team-cap-${m}`} value={m} />
              <Label htmlFor={`team-cap-${m}`}>
                {t(`admin:teamCaps.form.${m}`, { cap: status.defaultCap })}
              </Label>
            </div>
          ))}
        </RadioGroup>
        {mode === 'custom' && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={capId}>{t('admin:teamCaps.form.cap')}</Label>
            <Input
              id={capId}
              type="number"
              inputMode="numeric"
              min={CAP_MIN}
              max={CAP_MAX}
              value={cap}
              onChange={(e) => {
                setCap(e.target.value);
                setCapProblem(false);
              }}
              className="w-32"
              aria-invalid={capProblem}
              aria-describedby={`${capId}-hint`}
            />
            <p id={`${capId}-hint`} className="text-sm text-muted-foreground">
              {t('admin:teamCaps.form.capHint')}
            </p>
            {capProblem && (
              <p role="alert" className="text-sm text-destructive">
                {t('admin:teamCaps.errors.cap')}
              </p>
            )}
          </div>
        )}
      </fieldset>
      {capValid && newCap < size && (
        <p role="status" className="rounded-md border border-warning/60 bg-warning/10 p-3 text-sm">
          {t('admin:teamCaps.belowSize')}
        </p>
      )}

      <div className="flex flex-col gap-1">
        <Label htmlFor={reasonId}>{t('admin:teamCaps.form.reason')}</Label>
        <Textarea
          id={reasonId}
          value={reason}
          maxLength={REASON_MAX}
          onChange={(e) => {
            setReason(e.target.value);
            setReasonProblem(false);
          }}
          aria-invalid={reasonProblem}
          aria-describedby={`${reasonId}-hint`}
        />
        <p id={`${reasonId}-hint`} className="text-sm text-muted-foreground">
          {t('admin:teamCaps.form.reasonHint')}
        </p>
        {reasonProblem && (
          <p role="alert" className="text-sm text-destructive">
            {t('admin:teamCaps.errors.reason')}
          </p>
        )}
      </div>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      <Button className="self-start" disabled={busy} onClick={() => void save()}>
        {t('admin:teamCaps.form.save')}
      </Button>
    </section>
  );
}
