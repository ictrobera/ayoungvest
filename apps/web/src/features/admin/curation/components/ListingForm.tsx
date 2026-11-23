import type { OpportunitySourceDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import {
  GEOGRAPHY_REGIONS,
  OPPORTUNITY_TYPES,
  PROJECT_STAGES,
  SECTORS,
} from '@ayoungvest/shared/vocab';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  UNCONFIRMABLE,
  ZONES,
  type ListingField,
  type ListingValues,
  type Unconfirmable,
} from '../listing-form';

import { InlineSourceDialog } from './InlineSourceDialog';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { TagPicker } from '@/shared/components/TagPicker';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';
import { Textarea } from '@/shared/ui/textarea';

// The listing form (PP1.10-S08b; OPP-01, OPP-04, C-6, LEG-05): every OPP-01 field, a registered
// source, the deadline as the source states it (a date, an optional time and the source's zone, or
// rolling), and "Unconfirmed" next to each field that may be unclear at the source. The
// description stays a summary (1,500 characters) unless the source permits full text.

const o = limits.opportunity;
const SELECT = `${SELECT_TRIGGER_CLASS} w-full bg-background`;
const UNCONFIRMABLE_SET: ReadonlySet<string> = new Set(UNCONFIRMABLE);

// Field names, outside the markup (the text-literal rule reads strings in JSX as text).
const F = {
  type: 'type',
  sourceId: 'sourceId',
  rolling: 'rolling',
  deadlineDate: 'deadlineDate',
  deadlineTime: 'deadlineTime',
  deadlineTimezone: 'deadlineTimezone',
  publicationDate: 'publicationDate',
  deadline: 'deadline',
  eligibleGeography: 'eligibleGeography',
} as const;
const LEAD_TEXTS = [
  ['title', o.titleMax],
  ['organizationName', o.organizationMax],
] as const;
const LINK_TEXTS = [
  ['sourceUrl', o.urlMax, undefined],
  ['applicationUrl', o.urlMax, 'applicationUrl'],
] as const;
const PLACE_TAGS = [['regions', GEOGRAPHY_REGIONS, 'geographyRegions', o.geographiesMax]] as const;
const MORE_TAGS = [
  ['sectors', SECTORS, 'sectors', o.sectorsMax],
  ['stages', PROJECT_STAGES, 'projectStages', o.stagesMax],
] as const;
const LONG_TEXTS = [
  ['eligibility', o.longTextMax, 'eligibility'],
  ['benefits', o.longTextMax, 'benefits'],
  ['requirements', o.longTextMax, 'requirements'],
] as const;
const DESCRIPTION = 'description';

export function useListingMessage() {
  const { t } = useTranslation(['opportunities', 'profile', 'errors']);
  return (code: string) => {
    const limit = /^limit:\w+:(\d+)$/.exec(code);
    if (limit) return t('profile:edit.errors.limit', { count: Number(limit[1]) });
    return t(`opportunities:form.errors.${code}`, {
      defaultValue: t(`profile:edit.errors.${code}`, {
        defaultValue: t('errors:VALIDATION_FAILED'),
      }),
    });
  };
}

type Form = UseFormReturn<ListingValues>;

/** "Unconfirmed — check the source" for one field (OPP-04). */
function UnconfirmedBox({ form, field: name }: { form: Form; field: Unconfirmable }) {
  const { t } = useTranslation(['opportunities']);
  return (
    <Controller
      control={form.control}
      name="unconfirmed"
      render={({ field }) => (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4"
            checked={field.value.includes(name)}
            onChange={(event) =>
              field.onChange(
                event.target.checked
                  ? [...field.value, name]
                  : field.value.filter((f) => f !== name),
              )
            }
          />
          {t('opportunities:form.unconfirmed')}
        </label>
      )}
    />
  );
}

function Field({
  form,
  name,
  label,
  unconfirm,
  children,
}: {
  form: Form;
  name: ListingField;
  label: string;
  unconfirm?: Unconfirmable;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const message = useListingMessage();
  const id = useId();
  const error = form.formState.errors[name]?.message;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {unconfirm && UNCONFIRMABLE_SET.has(unconfirm) ? (
          <UnconfirmedBox form={form} field={unconfirm} />
        ) : null}
      </div>
      {children(id, error ? `${id}-error` : undefined)}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {message(String(error))}
        </p>
      ) : null}
    </div>
  );
}

export function ListingForm({ form, sources }: { form: Form; sources: OpportunitySourceDto[] }) {
  const { t } = useTranslation(['opportunities', 'vocab', 'admin']);
  const names = useDisplayNames();
  const values = useWatch({ control: form.control });
  const source = sources.find((s) => s.id === values.sourceId);
  const [registering, setRegistering] = useState(false);
  // A source registered here is chosen once its option exists (the list reloads after it).
  const [chosen, setChosen] = useState<string | null>(null);
  const appliedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chosen || appliedRef.current === chosen || !sources.some((s) => s.id === chosen)) return;
    appliedRef.current = chosen;
    form.setValue(F.sourceId, chosen, { shouldDirty: true });
  }, [chosen, sources, form]);
  const descriptionMax =
    source?.permittedUse === 'full_text_permitted' ? o.fullTextMax : o.descriptionMax;
  const text = (
    name: 'title' | 'organizationName' | 'sourceUrl' | 'applicationUrl',
    max: number,
    unconfirm?: Unconfirmable,
  ) => (
    <Field
      key={name}
      form={form}
      name={name}
      label={t(`opportunities:form.${name}`)}
      {...(unconfirm ? { unconfirm } : {})}
    >
      {(id, describedBy) => (
        <Input id={id} maxLength={max} aria-describedby={describedBy} {...form.register(name)} />
      )}
    </Field>
  );
  const long = (
    name: 'description' | 'eligibility' | 'benefits' | 'requirements',
    max: number,
    unconfirm?: Unconfirmable,
  ) => (
    <Field
      key={name}
      form={form}
      name={name}
      label={t(`opportunities:form.${name}`)}
      {...(unconfirm ? { unconfirm } : {})}
    >
      {(id, describedBy) => (
        <>
          <Textarea
            id={id}
            rows={4}
            maxLength={max}
            aria-describedby={describedBy}
            {...form.register(name)}
          />
          <p className="text-sm text-muted-foreground">
            {t('opportunities:form.count', { used: values[name]?.length ?? 0, max })}
          </p>
        </>
      )}
    </Field>
  );
  const message = useListingMessage();
  const tags = (
    name: 'regions' | 'sectors' | 'stages',
    options: readonly string[],
    vocab: string,
    max: number,
  ) => {
    const error = form.formState.errors[name]?.message;
    return (
      <div key={name} className="flex flex-col gap-1.5">
        <Controller
          control={form.control}
          name={name}
          render={({ field }) => (
            <TagPicker
              legend={t(`opportunities:form.${name}`)}
              options={options}
              label={(code) => t(`vocab:${vocab}.${code}`)}
              value={field.value}
              onChange={field.onChange}
              max={max}
            />
          )}
        />
        {name === 'regions' ? <UnconfirmedBox form={form} field={F.eligibleGeography} /> : null}
        {error ? <p className="text-sm text-destructive">{message(String(error))}</p> : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        {t('opportunities:form.guidance')}
      </p>
      {LEAD_TEXTS.map(([name, max]) => text(name, max))}
      <Field form={form} name="type" label={t('opportunities:form.type')}>
        {(id, describedBy) => (
          <select
            id={id}
            className={SELECT}
            aria-describedby={describedBy}
            {...form.register(F.type)}
          >
            <option value="">{t('opportunities:form.choose')}</option>
            {OPPORTUNITY_TYPES.map((code) => (
              <option key={code} value={code}>
                {t(`vocab:opportunityTypes.${code}`)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field form={form} name="sourceId" label={t('opportunities:form.sourceId')}>
        {(id, describedBy) => (
          <select
            id={id}
            className={SELECT}
            aria-describedby={describedBy}
            {...form.register(F.sourceId)}
          >
            <option value="">{t('opportunities:form.noSource')}</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {`${s.name} (${s.domains.join(', ')})`}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={() => setRegistering(true)}>
          {t('opportunities:sources.add')}
        </Button>
        <InlineSourceDialog
          open={registering}
          onOpenChange={setRegistering}
          onCreated={(created) => setChosen(created.id)}
        />
      </div>
      {source &&
      source.permittedUse !== 'link_and_summary' &&
      source.permittedUse !== 'full_text_permitted' ? (
        <p className="text-sm text-destructive">{t('opportunities:form.sourceNotPermitted')}</p>
      ) : null}
      {LINK_TEXTS.map(([name, max, unconfirm]) => text(name, max, unconfirm))}
      {PLACE_TAGS.map(([name, options, vocab, max]) => tags(name, options, vocab, max))}
      <Field form={form} name="countries" label={t('opportunities:form.countries')}>
        {(id) => (
          <Controller
            control={form.control}
            name="countries"
            render={({ field }) => (
              <div className="flex flex-col gap-2">
                <CountrySelect
                  id={id}
                  value={null}
                  onChange={(code) =>
                    code && !field.value.includes(code) && field.onChange([...field.value, code])
                  }
                />
                <div className="flex flex-wrap gap-1">
                  {field.value.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => field.onChange(field.value.filter((c) => c !== code))}
                      aria-label={t('opportunities:form.removeCountry', {
                        country: names.country(code),
                      })}
                    >
                      <Badge variant="secondary">{names.country(code)} ×</Badge>
                    </button>
                  ))}
                </div>
              </div>
            )}
          />
        )}
      </Field>
      {MORE_TAGS.map(([name, options, vocab, max]) => tags(name, options, vocab, max))}
      <fieldset className="flex flex-col gap-3 rounded-md border p-4">
        <legend className="px-1 font-medium">{t('opportunities:form.deadline')}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" {...form.register(F.rolling)} />
          {t('opportunities:form.rolling')}
        </label>
        {!values.rolling && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field
              form={form}
              name="deadlineDate"
              label={t('opportunities:form.deadlineDate')}
              unconfirm={F.deadline}
            >
              {(id, describedBy) => (
                <Input
                  id={id}
                  type="date"
                  aria-describedby={describedBy}
                  {...form.register(F.deadlineDate)}
                />
              )}
            </Field>
            <Field form={form} name="deadlineTime" label={t('opportunities:form.deadlineTime')}>
              {(id) => <Input id={id} type="time" {...form.register(F.deadlineTime)} />}
            </Field>
            <Field
              form={form}
              name="deadlineTimezone"
              label={t('opportunities:form.deadlineTimezone')}
            >
              {(id, describedBy) => (
                <select
                  id={id}
                  className={SELECT}
                  aria-describedby={describedBy}
                  {...form.register(F.deadlineTimezone)}
                >
                  {ZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        )}
        <p className="text-sm text-muted-foreground">{t('opportunities:form.deadlineHint')}</p>
      </fieldset>
      {long(DESCRIPTION, descriptionMax)}
      {LONG_TEXTS.map(([name, max, unconfirm]) => long(name, max, unconfirm))}
      <Field
        form={form}
        name="publicationDate"
        label={t('opportunities:form.publicationDate')}
        unconfirm={F.publicationDate}
      >
        {(id, describedBy) => (
          <Input
            id={id}
            type="date"
            aria-describedby={describedBy}
            {...form.register(F.publicationDate)}
          />
        )}
      </Field>
    </div>
  );
}
