import {
  checkLink,
  createPostSchema,
  POST_CATEGORIES,
  type CreatePostInput,
  type MentionsDowngradedDto,
} from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { ImagePlusIcon, Link2Icon, XIcon } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useFieldArray, useForm, useWatch, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { uploadPostImage } from '../api';
import { useCreatePost } from '../hooks';
import { activeMentions, toBody, type Picked } from '../mention-text';

import { MENTIONS_PER_POST, MentionInput } from './MentionInput';

import { ROUTES } from '@/app/routes';
import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { useUnsavedWarning } from '@/features/projects/edit/useUnsavedWarning';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';
import { showToast } from '@/shared/ui/toast';

// The post composer (PP1.8-S13, NET-05, NET-14, UI-05, ACC-03): a category, up to 3,000
// characters with @mentions, up to 4 images (uploaded at once, with progress) and up to 5 links,
// each showing the domain readers will see. What was typed stays on any error; leaving with
// unsent text asks first. Members whose email isn't confirmed see the verify prompt instead of
// "Post". After posting, mentions the server didn't link are explained.

const c = limits.content;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const POSTED = 'feed:composer.posted';
const TEXT = 'text';
const CATEGORY = 'category';
const LINKS = 'links';
type Values = { category: string; text: string; links: { url: string }[] };
type Image = { key: string; name: string; mediaId?: string; previewUrl?: string; fraction: number };
const EMPTY: Values = { category: '', text: '', links: [] };

/** One line for each reason a mention wasn't linked. */
function downgradeLines(d: MentionsDowngradedDto) {
  return (['overItemCap', 'overDailyCap', 'notAllowed'] as const)
    .filter((reason) => d[reason] > 0)
    .map((reason) => ({ reason, count: d[reason] }));
}

export function Composer() {
  const { t } = useTranslation(['feed', 'vocab', 'profile', 'errors', 'common']);
  const { formatNumber } = useFormat();
  const baseId = useId();
  const create = useCreatePost();
  const fileRef = useRef<HTMLInputElement>(null);
  const form = useForm<Values>({ defaultValues: EMPTY });
  const links = useFieldArray({ control: form.control, name: LINKS });
  const [picked, setPicked] = useState<Picked[]>([]);
  const [images, setImages] = useState<Image[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [imageProblem, setImageProblem] = useState<string | null>(null);
  const [downgraded, setDowngraded] = useState<ReturnType<typeof downgradeLines>>([]);
  const text = useWatch({ control: form.control, name: TEXT });
  const typedLinks = useWatch({ control: form.control, name: LINKS });
  const used = toBody(text, activeMentions(text, picked)).length;
  const uploading = images.some((i) => !i.mediaId);
  useUnsavedWarning(text.trim() !== '' || images.length > 0 || typedLinks.length > 0);

  const message = (code: string) => {
    const limit = /^limit:\w+:(\d+)$/.exec(code);
    if (limit) return t('profile:edit.errors.limit', { count: Number(limit[1]) });
    return t(`profile:edit.errors.${code}`, { defaultValue: t('errors:VALIDATION_FAILED') });
  };
  /** Field errors from the shared rules or the server, at their fields ("body" is the text). */
  const showErrors = (errors: Record<string, string>, rows: number[]) => {
    let shown = false;
    for (const [path, code] of Object.entries(errors)) {
      const [field, index] = path.split('.');
      const target =
        field === 'body'
          ? 'text'
          : field === 'links' && index !== undefined
            ? `links.${rows[Number(index)]}.url`
            : field;
      if (target === 'links') setProblem(message(code));
      else form.setError(target as Path<Values>, { type: 'rule', message: code });
      shown = true;
    }
    return shown;
  };

  const addImages = async (files: File[]) => {
    setImageProblem(null);
    let slots = c.imagesPerItem - images.length;
    for (const file of files) {
      if (!IMAGE_TYPES.includes(file.type)) {
        setImageProblem(t('feed:composer.imageType', { name: file.name }));
        continue;
      }
      if (file.size > c.imageBytesMax) {
        setImageProblem(t('feed:composer.imageTooLarge', { name: file.name }));
        continue;
      }
      if (slots <= 0) {
        setImageProblem(t('profile:edit.errors.limit', { count: c.imagesPerItem }));
        break;
      }
      slots -= 1;
      const key = crypto.randomUUID();
      setImages((list) => [...list, { key, name: file.name, fraction: 0 }]);
      const update = (change: Partial<Image>) =>
        setImages((list) => list.map((i) => (i.key === key ? { ...i, ...change } : i)));
      try {
        const done = await uploadPostImage(file, (fraction) => update({ fraction }));
        update({ ...done, fraction: 1 });
      } catch (error) {
        setImages((list) => list.filter((i) => i.key !== key));
        const { key: reason, values } = errorMessage(error);
        setImageProblem(
          t('feed:composer.imageFailed', { name: file.name, reason: t(reason, values ?? {}) }),
        );
      }
    }
  };

  // Checked with the shared rules here (not by the form), so errors set last time are cleared.
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    form.clearErrors();
    const values = form.getValues();
    setProblem(null);
    setDowngraded([]);
    const rows = values.links.flatMap((l, i) => (l.url.trim() ? [i] : []));
    const input: CreatePostInput = {
      body: toBody(values.text, activeMentions(values.text, picked)),
      category: values.category,
      links: rows.map((i) => values.links[i]!.url.trim()),
      mediaIds: images.flatMap((i) => (i.mediaId ? [i.mediaId] : [])),
    };
    const checked = createPostSchema.safeParse(input);
    if (!checked.success) {
      showErrors(
        Object.fromEntries(checked.error.issues.map((i) => [i.path.join('.'), i.message])),
        rows,
      );
      return;
    }
    try {
      const post = await create.mutateAsync(checked.data);
      form.reset(EMPTY);
      setPicked([]);
      setImages([]);
      setDowngraded(downgradeLines(post.mentionsDowngraded));
      void showToast((toast) => toast.success(t(POSTED)));
    } catch (error) {
      const fieldErrors = isApiError(error) ? error.details?.fieldErrors : undefined;
      const first = Object.fromEntries(
        Object.entries((fieldErrors ?? {}) as Record<string, string[]>).map(([k, v]) => [k, v[0]!]),
      );
      if (showErrors(first, rows)) return;
      const { key, values: params } = errorMessage(error);
      setProblem(t(key, params ?? {}));
    }
  };

  const err = (name: Path<Values>) => {
    const code = form.getFieldState(name, form.formState).error?.message;
    return code ? message(code) : null;
  };
  const textError = err('text');
  const categoryError = err('category');

  return (
    <form
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className="flex flex-col gap-4 rounded-lg border p-4"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${baseId}-text`}>{t('feed:composer.textLabel')}</Label>
        <MentionInput
          id={`${baseId}-text`}
          value={text}
          onChange={(value) => form.setValue(TEXT, value, { shouldDirty: true })}
          picked={picked}
          onPick={(person) =>
            setPicked((list) => [...list.filter((p) => p.id !== person.id), person])
          }
          describedBy={`${baseId}-count ${textError ? `${baseId}-text-error` : ''}`.trim()}
          invalid={!!textError}
        />
        <p
          id={`${baseId}-count`}
          className={cn('text-sm text-muted-foreground', used > c.postMax && 'text-destructive')}
        >
          {t('feed:composer.counter', {
            used: formatNumber(used),
            max: formatNumber(c.postMax),
          })}
        </p>
        {textError && (
          <p id={`${baseId}-text-error`} className="text-sm text-destructive">
            {textError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${baseId}-category`}>{t('feed:composer.category')}</Label>
        <select
          id={`${baseId}-category`}
          {...form.register(CATEGORY)}
          aria-invalid={!!categoryError}
          aria-describedby={categoryError ? `${baseId}-category-error` : undefined}
          className={cn(SELECT_TRIGGER_CLASS, 'w-full bg-background sm:w-72')}
        >
          <option value="">{t('feed:composer.chooseCategory')}</option>
          {POST_CATEGORIES.map((code) => (
            <option key={code} value={code}>
              {t(`vocab:postCategories.${code}`)}
            </option>
          ))}
        </select>
        {categoryError && (
          <p id={`${baseId}-category-error`} className="text-sm text-destructive">
            {categoryError}
          </p>
        )}
      </div>

      {images.length > 0 && (
        <ul
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          aria-label={t('feed:composer.images')}
        >
          {images.map((image) => (
            <li key={image.key} className="relative overflow-hidden rounded-md border">
              {image.previewUrl ? (
                <img src={image.previewUrl} alt="" className="aspect-square w-full object-cover" />
              ) : (
                <div className="flex aspect-square items-center justify-center p-2">
                  <progress
                    value={image.fraction}
                    max={1}
                    aria-label={t('feed:composer.uploading', { name: image.name })}
                    className="w-full"
                  />
                </div>
              )}
              {image.mediaId && (
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="absolute top-1 right-1"
                  aria-label={t('feed:composer.removeImage', { name: image.name })}
                  onClick={() => setImages((list) => list.filter((i) => i.key !== image.key))}
                >
                  <XIcon aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {imageProblem}
      </div>

      {links.fields.map((row, index) => {
        const url = typedLinks[index]?.url ?? '';
        const shown = url.trim() ? checkLink(url) : null;
        const error = err(`links.${index}.url`);
        const inputId = `${baseId}-link-${index}`;
        return (
          <div key={row.id} className="flex flex-col gap-1">
            <Label htmlFor={inputId}>{t('feed:composer.linkLabel', { number: index + 1 })}</Label>
            <div className="flex gap-2">
              <Input
                id={inputId}
                type="url"
                inputMode="url"
                autoComplete="url"
                {...form.register(`links.${index}.url`)}
                aria-invalid={!!error}
                aria-describedby={`${inputId}-note`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('feed:composer.removeLink', { number: index + 1 })}
                onClick={() => links.remove(index)}
              >
                <XIcon aria-hidden />
              </Button>
            </div>
            <p
              id={`${inputId}-note`}
              className={cn('text-sm text-muted-foreground', error && 'text-destructive')}
            >
              {error ??
                (shown &&
                  t(
                    shown.host === shown.asciiHost
                      ? 'feed:composer.linkShowsAs'
                      : 'feed:composer.linkShowsAsEncoded',
                    { host: shown.host, ascii: shown.asciiHost },
                  ))}
            </p>
          </div>
        );
      })}

      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void addImages(files);
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={images.length >= c.imagesPerItem}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlusIcon aria-hidden />
          {t('feed:addImage')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={links.fields.length >= c.linksPerPost}
          onClick={() => links.append({ url: '' })}
        >
          <Link2Icon aria-hidden />
          {t('feed:composer.addLink')}
        </Button>
      </div>

      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {downgraded.length > 0 && (
        <ul role="status" className="text-sm text-muted-foreground">
          {downgraded.map(({ reason, count }) => (
            <li key={reason}>
              {t(`feed:composer.downgraded.${reason}`, { count, max: MENTIONS_PER_POST })}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <Link to={ROUTES.legalConduct} className="underline underline-offset-4">
            {t('feed:composer.guidelines')}
          </Link>
        </p>
        <VerifyEmailPrompt>
          <Button type="submit" disabled={create.isPending || uploading}>
            {t('feed:composer.submit')}
          </Button>
        </VerifyEmailPrompt>
      </div>
    </form>
  );
}
