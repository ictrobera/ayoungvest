import { publishedLegalDocuments } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import Markdown from 'react-markdown';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { calendarDate, findLegalDocument, LegalDocumentPage } from './LegalDocumentPage';

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

const ROUTE_PATHS = ['/legal/:doc', '/legal/:doc/:version'];
const page = (path: string) =>
  renderApp(
    <QueryClientProvider client={new QueryClient()}>
      <Routes>
        {ROUTE_PATHS.map((routePath) => (
          <Route key={routePath} path={routePath} element={<LegalDocumentPage />} />
        ))}
      </Routes>
    </QueryClientProvider>,
    { path },
  );
const RAW_HTML = 'Hello <script>alert(1)</script> <b>bold</b>';

describe('LegalDocumentPage (PP1.1-S01, D-229, D-230)', () => {
  it('every published document has its Markdown file', () => {
    for (const doc of publishedLegalDocuments) {
      expect(findLegalDocument(doc.slug, doc.version, doc.locale), doc.slug).not.toBeNull();
    }
  });

  it('shows the approved title, version, publication date and the draft banner for v0 (test build)', async () => {
    page('/legal/terms');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Terms of Service');
    expect(screen.getByText(/^Version 0 · Published/)).toBeTruthy();
    expect(screen.getByText('Draft placeholder — not legally binding.')).toBeTruthy();
    expect(screen.getByText(/placeholder for the AyoungVest Terms of Service/)).toBeTruthy();
  });

  it('a specific version is reachable; an unknown version or document is "Page not found"', async () => {
    page('/legal/privacy/0');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Privacy Notice');
    cleanup();
    page('/legal/terms/9');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Page not found');
    cleanup();
    page('/legal/cookies');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Page not found');
  });

  it('production builds never show the v0 drafts (D-229)', async () => {
    vi.stubEnv('MODE', 'production');
    vi.resetModules();
    const fresh = await import('./LegalDocumentPage');
    expect(fresh.findLegalDocument('terms', undefined)).toBeNull();
    expect(fresh.findLegalDocument('terms', '0')).toBeNull();
  });

  it('a publication date shows the same calendar day in any timezone', () => {
    const date = calendarDate('2026-10-28');
    expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2026, 10, 28]);
  });

  it('raw HTML in Markdown is never rendered as HTML (no rehype-raw)', () => {
    const { container } = render(<Markdown>{RAW_HTML}</Markdown>);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
  });
});
