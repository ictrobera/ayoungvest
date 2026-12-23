import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { DesignationNotice } from './DesignationNotice';

import { AppLayout } from '@/app/layouts/AppLayout';
import { PublicLayout } from '@/app/layouts/PublicLayout';
import { STARTUPET_URL } from '@/shared/config/links';

// LEG-03 (PP1.14-S04, D-593): the designation notice in the public footer and the project editor
// (not on signed-in pages since D-689), with the StartupET link once its address is set (Q-29).

beforeAll(setupAppTest);
afterEach(cleanup);

const URL_SET = 'https://startup.example.org/';
const PAGE = 'page';
const SITE =
  'AyoungVest doesn’t grant startup designation. Designation comes only from the official StartupET platform.';

describe('DesignationNotice', () => {
  it('shows the text without a link while the address is unknown', () => {
    renderApp(<DesignationNotice variant="site" url={null} />);
    expect(screen.getByText(SITE)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('links the second sentence to StartupET in a new tab once the address is set', () => {
    renderApp(<DesignationNotice variant="project" url={URL_SET} />);
    const link = screen.getByRole('link', {
      name: 'To apply for designation, use the official StartupET platform.',
    });
    expect(link.getAttribute('href')).toBe('https://startup.example.org/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(
      screen.getByText(/Publishing a project on AyoungVest doesn’t make it a designated startup\./),
    ).toBeTruthy();
  });

  it('only ever has an https address configured', () => {
    expect(STARTUPET_URL === null || STARTUPET_URL.startsWith('https://')).toBe(true);
  });

  it('closes the public layout, even without legal links, but not the signed-in layout', () => {
    renderApp(<PublicLayout>{PAGE}</PublicLayout>);
    expect(screen.getByRole('contentinfo').textContent).toContain(SITE);
    cleanup();
    renderApp(<AppLayout>{PAGE}</AppLayout>);
    expect(screen.getByRole('main').textContent).not.toContain('startup designation');
  });
});
