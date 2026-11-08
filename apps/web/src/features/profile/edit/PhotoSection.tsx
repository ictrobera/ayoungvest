import type { Profile } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ProfilePhoto } from '../components/ProfileHeader';

import { CropDialog } from './CropDialog';
import { EditSection } from './EditSection';

import { isApiError } from '@/shared/api/api-error';
import { apiFetch, uploadFile } from '@/shared/api/client';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// The profile photo (PP1.3-S15, PRF-07, A-11): choose a JPEG, PNG or WebP image, crop it (or use
// it as is), and watch the upload progress; or remove the photo. The server checks the bytes and
// the 5 MB limit; the type check here only saves a wasted upload.

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function PhotoSection({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile', 'errors']);
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = progress !== null;

  const done = async (key: string) => {
    await queryClient.invalidateQueries({ queryKey: ['profile'] });
    showToast((toast) => toast.success(t(key)));
  };
  const failed = (error: unknown) => {
    if (isApiError(error) && error.code === 'UNSUPPORTED_TYPE') {
      return setProblem(t('profile:photo.wrongType'));
    }
    const { key, values } = errorMessage(error);
    setProblem(t(key, values ?? {}));
  };
  const choose = (file: File | undefined) => {
    setProblem(null);
    if (!file) return;
    if (!TYPES.includes(file.type)) return setProblem(t('profile:photo.wrongType'));
    setChosen(file);
  };
  const upload = async (photo: Blob) => {
    setChosen(null);
    if (photo.size > MAX_BYTES) return setProblem(t('errors:FILE_TOO_LARGE'));
    setProgress(0);
    try {
      await uploadFile('/me/avatar', photo, setProgress);
      await done('profile:photo.saved');
    } catch (error) {
      failed(error);
    } finally {
      setProgress(null);
    }
  };
  const remove = async () => {
    setProblem(null);
    try {
      await apiFetch<void>('/me/avatar', { method: 'DELETE' });
      await done('profile:photo.removed');
    } catch (error) {
      failed(error);
    }
  };

  return (
    <EditSection title={t('profile:photo.title')}>
      <div className="flex flex-wrap items-center gap-4">
        <ProfilePhoto profile={profile} />
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={busy} onClick={() => inputRef.current?.click()}>
            {profile.avatarUrl ? t('profile:photo.change') : t('profile:photo.choose')}
          </Button>
          {profile.avatarUrl && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void remove()}>
              {t('profile:photo.remove')}
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground">{t('profile:photo.hint')}</p>
      {busy && (
        <div className="flex max-w-sm flex-col gap-1.5">
          <span id="photo-progress" className="text-sm">
            {t('profile:photo.uploading', { percent: Math.round(progress * 100) })}
          </span>
          <progress
            aria-labelledby="photo-progress"
            value={progress}
            max={1}
            className="h-2 w-full accent-primary"
          />
        </div>
      )}
      <div role="alert" className="text-sm text-destructive empty:hidden">
        {problem}
      </div>
      {chosen && (
        <CropDialog file={chosen} onCancel={() => setChosen(null)} onDone={(p) => void upload(p)} />
      )}
    </EditSection>
  );
}
