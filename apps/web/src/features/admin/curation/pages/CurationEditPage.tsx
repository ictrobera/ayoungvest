import type { CurationOpportunityDto, DuplicateMatchDto } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { createListing, getCuration, listSources, updateListing } from '../api';
import { LifecycleActions } from '../components/LifecycleActions';
import { ListingForm } from '../components/ListingForm';
import { VerificationActions } from '../components/VerificationActions';
import {
  check,
  emptyListing,
  fieldFor,
  toFields,
  valuesOf,
  type ListingField,
  type ListingValues,
} from '../listing-form';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// /admin/opportunities/new and /admin/opportunities/:id (PP1.10-S08b; OPP-01, OPP-02, OPP-04; D-422):
// curators create a draft or edit a listing in any state, with every field at once. The form is
// checked with the API's schema first; the server's problems land on their fields. A source link
// already used by an open or draft listing stops the save and lists those listings: saving anyway
// needs a short reason (kept in the audit log). Saved listings get the action bar (S08c).

const REASON_MIN = 5;

function DuplicateWarning({
  matches,
  reason,
  onReason,
}: {
  matches: DuplicateMatchDto[];
  reason: string;
  onReason: (value: string) => void;
}) {
  const { t } = useTranslation(['opportunities', 'admin']);
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-md border border-destructive/50 p-4">
      <p className="font-medium">{t('opportunities:form.duplicateTitle')}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {matches.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-2">
            <Link
              to={`/admin/opportunities/${m.id}`}
              className="text-primary underline underline-offset-4"
            >
              {m.title}
            </Link>
            <Badge variant="outline">{t(`admin:curation.statuses.${m.status}`)}</Badge>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="duplicate-reason">{t('opportunities:form.duplicateReason')}</Label>
        <Textarea
          id="duplicate-reason"
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(event) => onReason(event.target.value)}
        />
      </div>
    </div>
  );
}

function Editor({ listing }: { listing: CurationOpportunityDto | null }) {
  const { t } = useTranslation(['opportunities', 'admin', 'errors']);
  const { formatDate } = useFormat();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sources = useQuery({ queryKey: keys.admin.sources(), queryFn: () => listSources() });
  const form = useForm<ListingValues>({
    defaultValues: listing ? valuesOf(listing) : emptyListing(),
  });
  const [duplicates, setDuplicates] = useState<DuplicateMatchDto[] | null>(null);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (listing) form.reset(valuesOf(listing));
  }, [listing, form]);

  const save = useMutation({
    mutationFn: (values: ListingValues) => {
      const body = {
        fields: toFields(values),
        ...(duplicates && reason.trim() ? { duplicateOverrideReason: reason.trim() } : {}),
      };
      return listing ? updateListing(listing.id, body) : createListing(body);
    },
    onSuccess: (saved) => {
      setDuplicates(null);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'curation'] });
      queryClient.setQueryData(keys.admin.curationListing(saved.id), saved);
      void showToast((toast) => toast.success(t('opportunities:form.saved')));
      if (!listing) void navigate(`/admin/opportunities/${saved.id}`, { replace: true });
    },
    onError: (error) => {
      if (isApiError(error) && error.code === 'DUPLICATE_SOURCE_URL') {
        setDuplicates((error.details?.matches as DuplicateMatchDto[] | undefined) ?? []);
        return;
      }
      const fieldErrors = isApiError(error) ? error.details?.fieldErrors : undefined;
      if (fieldErrors && typeof fieldErrors === 'object') {
        for (const [path, codes] of Object.entries(fieldErrors as Record<string, string[]>)) {
          if (codes[0]) form.setError(fieldFor(path), { type: 'server', message: codes[0] });
        }
        return;
      }
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });

  const submit = form.handleSubmit((values) => {
    const problems = check(values);
    const fields = Object.keys(problems) as ListingField[];
    if (fields.length > 0) {
      for (const field of fields) {
        form.setError(field, { type: 'client', message: problems[field] ?? 'VALIDATION_FAILED' });
      }
      form.setFocus(fields[0]!);
      return;
    }
    if (duplicates && reason.trim().length < REASON_MIN) {
      void showToast((toast) => toast.error(t('opportunities:form.duplicateReasonNeeded')));
      return;
    }
    save.mutate(values);
  });

  const title = listing ? listing.title : t('admin:curation.new');
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageMeta title={title} />
      <Link
        to={ROUTES.adminOpportunities}
        className="inline-flex items-center gap-1 self-start text-sm underline underline-offset-4"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {t('admin:curation.title')}
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
        {listing && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">{t(`admin:curation.statuses.${listing.status}`)}</Badge>
            <Badge variant="outline">
              {t(`admin:curation.verifications.${listing.verificationStatus}`)}
            </Badge>
            {t('opportunities:labels.lastChecked', {
              date: formatDate(new Date(listing.lastCheckedAt)),
            })}
          </p>
        )}
      </header>
      {listing && <VerificationActions listing={listing} />}
      {listing && <LifecycleActions listing={listing} />}
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-6">
        <ListingForm form={form} sources={sources.data ?? []} />
        {duplicates && (
          <DuplicateWarning matches={duplicates} reason={reason} onReason={setReason} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            {duplicates
              ? t('opportunities:form.saveAnyway')
              : listing
                ? t('opportunities:form.save')
                : t('opportunities:form.saveDraft')}
          </Button>
        </div>
      </form>
    </section>
  );
}

export function CurationEditPage() {
  const { id } = useParams();
  const query = useQuery({
    queryKey: keys.admin.curationListing(id ?? 'new'),
    queryFn: () => getCuration(id!),
    enabled: !!id,
    retry: (count, error) => !(isApiError(error) && error.status === 404) && count < 2,
  });
  if (!id) return <Editor listing={null} />;
  if (isApiError(query.error) && query.error.status === 404) return <NotFoundPage />;
  if (!query.data) return null;
  return <Editor listing={query.data} />;
}
