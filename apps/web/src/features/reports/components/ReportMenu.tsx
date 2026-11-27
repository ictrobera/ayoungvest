import type { ReportTargetType } from '@ayoungvest/shared';
import { EllipsisIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useReport } from './ReportDialog';

import { useSession } from '@/features/auth/useSession';
import { Button } from '@/shared/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';

// A ⋯ menu with only "Report", for pages that had no menu (a project, an opportunity; PP1.11-S07a,
// D-495). Signed-in viewers only; callers leave it out for the item's own team.

export function ReportMenu({
  targetType,
  targetId,
}: {
  targetType: ReportTargetType;
  targetId: string;
}) {
  const { t } = useTranslation('moderation');
  const signedIn = !!useSession().data?.user;
  const report = useReport(targetType, targetId);
  if (!signedIn) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t('moderation:report.more')}
          >
            <EllipsisIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">{report.item}</DropdownMenuContent>
      </DropdownMenu>
      {report.dialog}
    </>
  );
}
