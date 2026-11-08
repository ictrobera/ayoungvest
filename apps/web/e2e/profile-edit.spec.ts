import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// Profile editing, full stack (PP1.3-S13, S14, PRF-01, PRF-02, PRF-06, D-269, D-271). The
// edit-profile account is used only here; the seed resets it before every run. One run (desktop):
// the tests change it.

async function signIn(page: Page) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(E2E_EMAIL.editProfile);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

test.describe('profile editing', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the tests change the edit-profile account');
  test.describe.configure({ mode: 'serial' });

  test('basics, about and visibility are saved and shown on the profile', async ({
    page,
    browser,
  }) => {
    await signIn(page);
    await page.goto('/profile');
    await page.getByRole('link', { name: 'Edit profile' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit profile' })).toBeVisible();
    const profileUrl = await page.getByRole('link', { name: 'View profile' }).getAttribute('href');

    await page.getByLabel('Name').fill('Hanna Girma');
    await page.getByLabel('Headline').fill('Builds irrigation sensors');
    await page.getByLabel('Bio').fill('Engineer from Hawassa.');
    await expect(page.getByText('22 of 2000 characters')).toBeVisible();
    await page.getByLabel('City or town').fill('Hawassa');
    await page.getByRole('button', { name: 'Save changes' }).first().click();
    await expect(page.getByText('Changes saved.')).toBeVisible();

    await page.getByRole('button', { name: 'Founder', exact: true }).click();
    await page.getByRole('button', { name: 'Add link' }).click();
    await page.getByLabel('Link name').fill('Website');
    await page.getByLabel('Web address').fill('example.com');
    await page.getByRole('button', { name: 'Save changes' }).nth(1).click();
    await expect(
      page.getByText('Enter a web address that starts with http:// or https://.').first(),
    ).toBeVisible();
    await page.getByLabel('Web address').fill('https://example.com');
    await page.getByRole('button', { name: 'Save changes' }).nth(1).click();
    await expect(page.getByText('Changes saved.').last()).toBeVisible();

    await page.getByRole('radio', { name: 'Public' }).click();
    await expect(page.getByText('Profile visibility saved.')).toBeVisible();

    // A visitor (no session) now sees the public profile with the new details.
    const visitor = await browser.newContext();
    const view = await visitor.newPage();
    await view.goto(profileUrl!);
    await expect(view.getByRole('heading', { level: 1, name: 'Hanna Girma' })).toBeVisible();
    await expect(view.getByText('Builds irrigation sensors')).toBeVisible();
    await expect(view.getByText('Founder', { exact: true })).toBeVisible();
    await expect(view.getByRole('link', { name: 'Website' })).toBeVisible();
    await visitor.close();
  });

  test('entries are added, reordered by keyboard and deleted', async ({ page }) => {
    await signIn(page);
    await page.goto('/profile/edit');

    for (const [title, year] of [
      ['Lead engineer', '2023'],
      ['Field engineer', '2021'],
      ['Intern', '2019'],
    ] as const) {
      await page.getByRole('button', { name: 'Add experience' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add experience' });
      await dialog.getByLabel('Job title').fill(title);
      await dialog.getByLabel('Organization').fill('Sensa');
      await dialog.getByLabel('Month').first().selectOption('3');
      await dialog.getByLabel('Year').first().fill(year);
      await dialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText(title, { exact: true })).toBeVisible();
    }

    await page.getByRole('button', { name: 'Move Lead engineer down' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Lead engineer moved to position 2 of 3.')).toBeAttached();
    await page.getByRole('button', { name: 'Delete Intern' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete entry' }).click();
    await expect(page.getByText('Intern', { exact: true })).toBeHidden();

    await page.getByRole('button', { name: 'Add education or training' }).click();
    const education = page.getByRole('dialog', { name: 'Add education or training' });
    await education.getByLabel('School or institution').fill('Hawassa University');
    await education.getByLabel('Qualification').fill('BSc Electrical Engineering');
    await education.getByRole('button', { name: 'Save changes' }).click();
    await expect(education).toBeHidden();

    await page.getByRole('button', { name: 'Add research or publication' }).click();
    const publication = page.getByRole('dialog', { name: 'Add research or publication' });
    await publication.getByLabel('Title').fill('Low-cost soil sensors');
    await publication.getByLabel('Year').fill('2025');
    await publication.getByRole('button', { name: 'Save changes' }).click();
    await expect(publication).toBeHidden();

    // The profile shows the new order and every list.
    await page.getByRole('link', { name: 'View profile' }).click();
    const titles = page.getByRole('heading', { level: 3 });
    await expect(titles.first()).toHaveText('Field engineer');
    await expect(titles.nth(1)).toHaveText('Lead engineer');
    await expect(page.getByText('BSc Electrical Engineering')).toBeVisible();
    await expect(page.getByText('Low-cost soil sensors')).toBeVisible();
  });

  // Needs S3 storage (RustFS), which only the integration job starts in CI; the upload pipeline
  // itself is covered there (PP1.3-S06). Locally: E2E_STORAGE=1 with docker compose running.
  // Skipped when it is declared, so no page (and no accessibility scan of a blank page) runs.
  (process.env.E2E_STORAGE ? test : test.skip)(
    'a photo is cropped, uploaded and removed',
    async ({ page }) => {
      await signIn(page);
      await page.goto('/profile/edit');
      const fileInput = page.locator('input[type="file"]');

      await fileInput.setInputFiles({
        name: 'me.gif',
        mimeType: 'image/gif',
        buffer: Buffer.from('GIF89a'),
      });
      await expect(page.getByText('Choose a JPEG, PNG or WebP image.')).toBeVisible();

      // A wide JPEG, drawn in the browser.
      const jpeg = await page.evaluate(async () => {
        const canvas = Object.assign(document.createElement('canvas'), {
          width: 1600,
          height: 900,
        });
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#1d6b45';
        context.fillRect(0, 0, 1600, 900);
        const blob = await new Promise<Blob>((done) =>
          canvas.toBlob((b) => done(b!), 'image/jpeg'),
        );
        return [...new Uint8Array(await blob.arrayBuffer())];
      });
      await fileInput.setInputFiles({
        name: 'me.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from(jpeg),
      });
      const dialog = page.getByRole('dialog', { name: 'Crop your photo' });
      await dialog.getByRole('group', { name: 'Photo crop area' }).focus();
      await page.keyboard.press('+');
      await page.keyboard.press('ArrowLeft');
      await dialog.getByRole('button', { name: 'Save photo' }).click();
      await expect(page.getByText('Photo saved.')).toBeVisible();
      const avatar = page.getByRole('img', { name: /^Photo of / });
      await expect(avatar).toHaveAttribute('src', /\.webp$/);

      await page.getByRole('button', { name: 'Remove photo' }).click();
      await expect(page.getByText('Photo removed.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Choose photo' })).toBeVisible();
    },
  );
});
