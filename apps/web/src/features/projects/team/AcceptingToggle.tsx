import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { setAcceptingJoinRequests } from './api';

import { projectEditPath } from '@/app/routes';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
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
import { Switch } from '@/shared/ui/switch';

const CHOICES = ['keep', 'close'] as const;

// "Accepting join requests" (PP1.7-S08, D-g): turning it off asks whether to keep reviewing the
// pending requests (the default) or close them with a neutral notice, and suggests updating the
// support the project needs. Invitations work either way.

export function AcceptingToggle({
  projectId,
  accepting,
}: {
  projectId: string;
  accepting: boolean;
}) {
  const { t } = useTranslation(['projects', 'common']);
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [choice, setChoice] = useState<'keep' | 'close'>('keep');
  const save = async (next: boolean, closePending = false) => {
    await setAcceptingJoinRequests(projectId, { accepting: next, closePending });
    await queryClient.invalidateQueries({ queryKey: keys.projects.detail(projectId) });
    await queryClient.invalidateQueries({ queryKey: keys.projects.joinRequestsAll(projectId) });
  };
  return (
    <div className="flex flex-col gap-2 rounded-md border p-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="accepting-requests">{t('projects:accepting.label')}</Label>
        <Switch
          id="accepting-requests"
          checked={accepting}
          onCheckedChange={(next) => (next ? void save(true) : setAsking(true))}
        />
      </div>
      {!accepting && (
        <p className="text-sm text-muted-foreground">{t('projects:join.notAccepting')}</p>
      )}
      {asking && (
        <Dialog open onOpenChange={(open) => !open && setAsking(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('projects:accepting.offTitle')}</DialogTitle>
              <DialogDescription>{t('projects:accepting.offText')}</DialogDescription>
            </DialogHeader>
            <RadioGroup value={choice} onValueChange={(v) => setChoice(v as 'keep' | 'close')}>
              {CHOICES.map((value) => (
                <div key={value} className="flex items-center gap-2">
                  <RadioGroupItem id={`accepting-${value}`} value={value} />
                  <Label htmlFor={`accepting-${value}`}>{t(`projects:accepting.${value}`)}</Label>
                </div>
              ))}
            </RadioGroup>
            <p className="text-sm text-muted-foreground">
              {t('projects:accepting.support')}{' '}
              <Link to={projectEditPath(projectId)} className="underline">
                {t('projects:accepting.editSupport')}
              </Link>
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAsking(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                onClick={() => void save(false, choice === 'close').then(() => setAsking(false))}
              >
                {t('projects:accepting.confirm')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
