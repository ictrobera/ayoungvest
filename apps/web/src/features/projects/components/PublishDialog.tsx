import { PROJECT_VISIBILITIES, type ProjectDto, type ProjectVisibility } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { changeVisibility, publishProject, type PublishInput } from '../api';
import { useAnySaving } from '../edit/save-status';
import { useProjectChange } from '../hooks';

import { ROUTES } from '@/app/routes';
import { analytics } from '@/features/analytics/analytics';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { showToast } from '@/shared/ui/toast';

// Publish, or change who can see a published project (PP1.6-S13, PRJ-06, PRJ-07, D-c, D-d,
// D-295, D-314): a level must be chosen (nothing preselected when publishing), one plain line per
// level. Private needs nothing; Invited shows the IP notice as information; Members and Public
// summary show it with a required checkbox. When changing the level later, the checkbox appears
// only if the server asks for it (a new notice version, or never accepted at this level). The
// dialog links to the IP notice; the IP guidance link comes with counsel's document (G-6).

const ACK_LEVELS: readonly ProjectVisibility[] = ['members', 'public_summary'];
const LEVELS = [...PROJECT_VISIBILITIES].reverse(); // most private first
const ACK_ID = 'publish-ip-ack';

export function PublishDialog({
  project,
  mode,
  onClose,
}: {
  project: ProjectDto;
  mode: 'publish' | 'change';
  onClose: () => void;
}) {
  const { t } = useTranslation(['projects', 'errors', 'common']);
  const saving = useAnySaving();
  const [level, setLevel] = useState<ProjectVisibility | ''>(
    mode === 'change' ? project.visibility : '',
  );
  const [ack, setAck] = useState(false);
  const [askAck, setAskAck] = useState(mode === 'publish');
  const [problem, setProblem] = useState<string | null>(null);
  const change = useProjectChange(project.id, (body: PublishInput) =>
    mode === 'publish' ? publishProject(project.id, body) : changeVisibility(project.id, body),
  );
  const needsAck = level !== '' && ACK_LEVELS.includes(level) && askAck;

  const submit = async () => {
    setProblem(null);
    if (!level) return setProblem(t('errors:VISIBILITY_REQUIRED'));
    if (needsAck && !ack) return setProblem(t('projects:publish.ackRequired'));
    try {
      await change.mutateAsync({
        visibility: level,
        ...(needsAck ? { ipNoticeAcknowledged: true } : {}),
      });
      if (mode === 'publish') void analytics.event('project_published'); // PP1.14-S07
      showToast((toast) =>
        toast.success(
          t(mode === 'publish' ? 'projects:publish.published' : 'projects:publish.changed'),
        ),
      );
      onClose();
    } catch (error) {
      if (isApiError(error) && error.code === 'IP_NOTICE_REQUIRED') {
        setAskAck(true);
        return setProblem(t('errors:IP_NOTICE_REQUIRED'));
      }
      const missing = isApiError(error)
        ? (error.details?.missing as string[] | undefined)
        : undefined;
      const { key, values } = errorMessage(error);
      setProblem(
        missing?.length
          ? `${t(key, values ?? {})} ${t('projects:publish.missing', {
              fields: missing.map((field) => t(`projects:form.${field}`)).join(', '),
            })}`
          : t(key, values ?? {}),
      );
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t(mode === 'publish' ? 'projects:publish.title' : 'projects:publish.changeTitle')}
          </DialogTitle>
          <DialogDescription>{t('projects:publish.text')}</DialogDescription>
        </DialogHeader>
        <RadioGroup
          aria-label={t('projects:visibility.label')}
          value={level}
          onValueChange={(value) => setLevel(value as ProjectVisibility)}
          className="gap-4"
        >
          {LEVELS.map((option) => (
            <div key={option} className="flex items-start gap-3">
              <RadioGroupItem
                id={`level-${option}`}
                value={option}
                aria-describedby={`level-${option}-hint`}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-1">
                <Label htmlFor={`level-${option}`}>
                  {t(`projects:visibility.${option}.label`)}
                </Label>
                <p id={`level-${option}-hint`} className="text-sm text-muted-foreground">
                  {t(`projects:visibility.${option}.hint`)}
                </p>
              </div>
            </div>
          ))}
        </RadioGroup>
        {level !== '' && level !== 'private' && (
          <div className="flex flex-col gap-3 rounded-md border p-3 text-sm">
            <p>{t('projects:publish.ipNotice')}</p>
            <Link
              to={ROUTES.legalIp}
              target="_blank"
              className="font-medium text-primary underline"
            >
              {t('projects:publish.readIpNotice')}
            </Link>
            {needsAck && (
              <div className="flex items-start gap-3">
                <Checkbox
                  id={ACK_ID}
                  checked={ack}
                  onCheckedChange={(checked) => setAck(checked === true)}
                  className="mt-0.5"
                />
                <Label htmlFor={ACK_ID} className="font-normal">
                  {t('projects:publish.ack')}
                </Label>
              </div>
            )}
          </div>
        )}
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button disabled={change.isPending || saving} onClick={() => void submit()}>
            {t(mode === 'publish' ? 'projects:publish.submit' : 'projects:publish.changeSubmit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
