import { BANNER_TEXT_MAX, settingValueSchemas, type AnnouncementBanner } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSaveSetting } from '../api';
import { fromZonedInput, toZonedInput } from '../zoned-time';

import { SaveButton, SettingCard, useProblemText } from './SettingForms';

import { BannerView } from '@/shared/components/BannerView';
import { zoneName } from '@/shared/lib/zone-name';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';

// The announcement banner editor (PP1.13-S05a; D-559, D-576, D-582): texts per language (English
// required), level, an https link, start and end in the reporting time zone with UTC shown, the
// audience, and a live preview. Checked with the shared schema before it is sent; the server
// assigns the ID and refuses an end already passed.

const LANGS = ['en', 'am', 'om'] as const;
const LEVELS = ['info', 'warning'] as const;
const AUDIENCES = ['everyone', 'signed_in'] as const;
const TIME_FIELDS = ['startsAt', 'endsAt'] as const;
const LINK = 'linkUrl';
const schema = settingValueSchemas['site.announcementBanner'];

type Draft = {
  texts: Record<(typeof LANGS)[number], string>;
  level: (typeof LEVELS)[number];
  linkUrl: string;
  startsAt: string;
  endsAt: string;
  audience: (typeof AUDIENCES)[number];
};

const draftOf = (b: AnnouncementBanner | null, tz: string): Draft => ({
  texts: { en: b?.texts.en ?? '', am: b?.texts.am ?? '', om: b?.texts.om ?? '' },
  level: b?.level ?? 'info',
  linkUrl: b?.linkUrl ?? '',
  startsAt: b ? toZonedInput(b.startsAt, tz) : '',
  endsAt: b ? toZonedInput(b.endsAt, tz) : '',
  audience: b?.audience ?? 'everyone',
});

/** The value to send, and the problems found per field (`texts.en`, `endsAt`, …). */
export function bannerValue(draft: Draft, tz: string, now: Date) {
  const texts = Object.fromEntries(
    LANGS.map((l) => [l, draft.texts[l].trim()]).filter(([l, text]) => l === 'en' || text),
  );
  const startsAt = fromZonedInput(draft.startsAt, tz);
  const endsAt = fromZonedInput(draft.endsAt, tz);
  const value = {
    texts,
    level: draft.level,
    linkUrl: draft.linkUrl.trim() || null,
    startsAt,
    endsAt,
    audience: draft.audience,
  };
  const problems: Record<string, string[]> = {};
  const add = (path: string, code: string) => (problems[path] ??= []).push(code);
  if (!startsAt) add('startsAt', 'REQUIRED');
  if (!endsAt) add('endsAt', 'REQUIRED');
  const result = schema.safeParse(value);
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (issue.path[0] === 'startsAt' || issue.path[0] === 'endsAt') {
        if (startsAt && endsAt) add(String(issue.path[0]), issue.message);
      } else add(issue.path.join('.') || 'value', issue.message);
    }
  }
  if (endsAt && Date.parse(endsAt) <= now.getTime()) add('endsAt', 'ENDS_IN_PAST');
  return { value, problems };
}

export function BannerEditor({ banner, tz }: { banner: AnnouncementBanner | null; tz: string }) {
  const { t, i18n } = useTranslation('admin');
  const text = useProblemText();
  const [draft, setDraft] = useState<Draft>(() => draftOf(banner, tz));
  const [shown, setShown] = useState<Record<string, string[]>>({});
  const { save, busy, problems, failure, dialog } = useSaveSetting('site.announcementBanner');
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));
  const utc = (local: string) => {
    const iso = fromZonedInput(local, tz);
    if (!iso) return null;
    const time = new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(new Date(iso));
    return t('settings.banner.utc', { time });
  };
  const fieldError = (path: string) =>
    shown[path]?.length ? (
      <p id={`banner-${path}-error`} className="text-sm text-destructive">
        {text(shown[path][0]!)}
      </p>
    ) : null;
  const invalid = (path: string) => ({
    'aria-invalid': Boolean(shown[path]?.length),
    'aria-describedby': shown[path]?.length ? `banner-${path}-error` : undefined,
  });

  const submit = () => {
    const { value, problems: found } = bannerValue(draft, tz, new Date());
    setShown(found);
    if (Object.keys(found).length === 0) void save(value);
  };

  return (
    <SettingCard
      title={t('settings.banner.title')}
      hint={banner ? undefined : t('settings.banner.none')}
      problems={problems}
      failure={failure}
      footer={
        <div className="flex flex-wrap gap-2">
          <SaveButton busy={busy} onClick={submit} label={t('settings.banner.save')} />
          {banner && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                void save(null).then((done) => {
                  if (done) setDraft(draftOf(null, tz));
                })
              }
            >
              {t('settings.banner.remove')}
            </Button>
          )}
        </div>
      }
    >
      {dialog}
      {LANGS.map((lang) => {
        const id = `banner-texts.${lang}`;
        return (
          <div key={lang} className="flex flex-col gap-1">
            <Label htmlFor={id}>{t(`settings.banner.text.${lang}`)}</Label>
            <Input
              id={id}
              lang={lang}
              value={draft.texts[lang]}
              onChange={(e) => set({ texts: { ...draft.texts, [lang]: e.target.value } })}
              {...invalid(`texts.${lang}`)}
            />
            <p className="text-xs text-muted-foreground">
              {t('settings.banner.count', {
                count: draft.texts[lang].trim().length,
                max: BANNER_TEXT_MAX,
              })}
            </p>
            {fieldError(`texts.${lang}`)}
          </div>
        );
      })}

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">{t('settings.banner.level')}</legend>
        <RadioGroup
          value={draft.level}
          onValueChange={(v) => set({ level: v as Draft['level'] })}
          className="flex flex-col gap-2"
        >
          {LEVELS.map((level) => (
            <div key={level} className="flex min-h-11 items-center gap-3">
              <RadioGroupItem id={`banner-level-${level}`} value={level} />
              <Label htmlFor={`banner-level-${level}`}>
                {t(`settings.banner.levels.${level}`)}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>

      <div className="flex flex-col gap-1">
        <Label htmlFor="banner-linkUrl">{t('settings.banner.link')}</Label>
        <Input
          id="banner-linkUrl"
          type="url"
          inputMode="url"
          value={draft.linkUrl}
          onChange={(e) => set({ linkUrl: e.target.value })}
          {...invalid(LINK)}
        />
        {fieldError(LINK)}
      </div>

      <p className="text-sm text-muted-foreground">
        {t('settings.banner.zone', { zone: zoneName(tz, i18n.language) })}
      </p>
      <div className="flex flex-wrap gap-4">
        {TIME_FIELDS.map((field) => (
          <div key={field} className="flex flex-col gap-1">
            <Label htmlFor={`banner-${field}`}>{t(`settings.banner.${field}`)}</Label>
            <Input
              id={`banner-${field}`}
              type="datetime-local"
              value={draft[field]}
              onChange={(e) => set({ [field]: e.target.value })}
              className="w-56"
              {...invalid(field)}
            />
            {utc(draft[field]) && (
              <p className="text-xs text-muted-foreground">{utc(draft[field])}</p>
            )}
            {fieldError(field)}
          </div>
        ))}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">{t('settings.banner.audience')}</legend>
        <RadioGroup
          value={draft.audience}
          onValueChange={(v) => set({ audience: v as Draft['audience'] })}
          className="flex flex-col gap-2"
        >
          {AUDIENCES.map((audience) => (
            <div key={audience} className="flex min-h-11 items-center gap-3">
              <RadioGroupItem id={`banner-audience-${audience}`} value={audience} />
              <Label htmlFor={`banner-audience-${audience}`}>
                {t(`settings.banner.audiences.${audience}`)}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>

      {draft.texts.en.trim() && (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">{t('settings.banner.preview')}</p>
          <div className="overflow-hidden rounded-md border">
            <BannerView
              text={draft.texts.en.trim()}
              lang="en"
              level={draft.level}
              linkUrl={draft.linkUrl.trim() || null}
            />
          </div>
        </div>
      )}
    </SettingCard>
  );
}
