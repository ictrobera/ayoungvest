import type { Profile } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';

import { CropDialog } from './CropDialog';
import { PhotoSection } from './PhotoSection';

// The profile photo (PP1.3-S15, PRF-07, A-11): the crop dialog by keyboard and "Use as is", the
// type check, upload progress through XMLHttpRequest, and server errors in words.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PROFILE = { userId: 'u1', displayName: 'Hanna Girma', avatarUrl: null } as Profile;

/** A fake XMLHttpRequest that reports half the upload, then answers with `status`. */
function stubUpload(status: number, body: unknown) {
  const sent: FormData[] = [];
  class FakeXhr {
    status = 0;
    responseText = '';
    upload: { onprogress?: (event: Partial<ProgressEvent>) => void } = {};
    onload?: () => void;
    onerror?: () => void;
    open = vi.fn();
    setRequestHeader = vi.fn();
    withCredentials = false;
    getResponseHeader = () => null;
    send(form: FormData) {
      sent.push(form);
      this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
      setTimeout(() => {
        this.status = status;
        this.responseText = JSON.stringify(body);
        this.onload?.();
      }, 20);
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  return sent;
}

function show(ui: React.ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18next}>{ui}</I18nextProvider>
    </QueryClientProvider>,
  );
}

const fileInput = () => document.querySelector('input[type="file"]') as HTMLInputElement;
const pick = (file: File) => fireEvent.change(fileInput(), { target: { files: [file] } });
const photo = (type = 'image/png') => new File([new Uint8Array(10)], 'me.png', { type });

// The crop offsets in px, read from the image's translate(calc(-50% + x px), ...). jsdom 31 writes
// calc() as browsers do ("- 10px", or just "-50%" for 0), so the test reads numbers, not text.
function offsets(image: HTMLElement) {
  const args = /translate\((.+)\)$/.exec(image.style.transform)![1]!.split(/,\s*(?![^(]*\))/);
  const px = (arg: string) => {
    const m = /([+-])\s*(-?[\d.]+)px/.exec(arg.replace(/^calc\(-50%/, ''));
    return m ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : 0;
  };
  return { x: px(args[0]!), y: px(args[1]!) };
}

describe('photo', () => {
  it('refuses a GIF before uploading', async () => {
    const sent = stubUpload(200, { data: {} });
    show(<PhotoSection profile={PROFILE} />);
    pick(photo('image/gif'));
    expect(await screen.findByText('Choose a JPEG, PNG or WebP image.')).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it('"Use as is" uploads the original and shows the progress', async () => {
    const sent = stubUpload(200, { data: {} });
    show(<PhotoSection profile={PROFILE} />);
    const file = photo();
    pick(file);
    fireEvent.click(await screen.findByRole('button', { name: 'Use as is' }));
    expect(await screen.findByText('Uploading photo… 50%')).toBeTruthy();
    expect(sent[0]!.get('file')).toBe(file);
    await waitFor(() => expect(screen.queryByText(/Uploading photo/)).toBeNull());
  });

  it('a server error is shown in words', async () => {
    stubUpload(422, {
      error: { code: 'IMAGE_TOO_COMPLEX', message: 'x', requestId: 'r' },
    });
    show(<PhotoSection profile={PROFILE} />);
    pick(photo());
    fireEvent.click(await screen.findByRole('button', { name: 'Use as is' }));
    expect(
      await screen.findByText("This image couldn't be made small enough. Try a simpler photo."),
    ).toBeTruthy();
  });

  it('the crop area moves and zooms by keyboard; Escape cancels', async () => {
    const onCancel = vi.fn();
    show(<CropDialog file={photo()} onCancel={onCancel} onDone={vi.fn()} />);
    const area = await screen.findByRole('group', { name: 'Photo crop area' });
    const image = area.querySelector('img')!;
    Object.defineProperty(image, 'naturalWidth', { value: 800 });
    Object.defineProperty(image, 'naturalHeight', { value: 400 });
    fireEvent.load(image);
    const zoom = screen.getByLabelText('Zoom') as HTMLInputElement;
    fireEvent.keyDown(area, { key: '+' });
    expect(Number(zoom.value)).toBeCloseTo(1.1);
    fireEvent.keyDown(area, { key: 'ArrowLeft' });
    expect(offsets(image)).toEqual({ x: -10, y: 0 });
    // The photo always covers the square: it can't move past its edge
    // (400 px tall at zoom 1.1 is 281.6 px on screen, so 12.8 px over each edge of the 256 px square).
    for (let i = 0; i < 100; i++) fireEvent.keyDown(area, { key: 'ArrowUp' });
    expect(offsets(image).x).toBe(-10);
    expect(offsets(image).y).toBeCloseTo(-12.8);
    fireEvent.keyDown(area, { key: 'Escape' });
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
  });
});
