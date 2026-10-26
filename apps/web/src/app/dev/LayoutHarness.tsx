import { useTranslation } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router';

import { AdminLayout } from '../layouts/AdminLayout';
import { AppLayout } from '../layouts/AppLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { ROUTES } from '../routes';

// TEMPORARY (PM0.3-S05, removed in S06): renders a layout in a MemoryRouter so the layout E2E tests
// can run before S06 adds the route tree. Loaded only in dev/test builds, at
// `/__layouts?layout=app|public|admin&path=/home` (main.tsx); never part of a production build.

const LAYOUTS = { app: AppLayout, public: PublicLayout, admin: AdminLayout };

export default function LayoutHarness() {
  const params = new URLSearchParams(window.location.search);
  const name = params.get('layout');
  const Layout = name === 'public' || name === 'admin' ? LAYOUTS[name] : LAYOUTS.app;
  const path = params.get('path') ?? ROUTES.home;
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<HarnessPage />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

function HarnessPage() {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="text-2xl font-semibold">{t('common:appName')}</h1>
      <p className="mt-2 text-muted-foreground">{t('common:placeholder.status', { count: 0 })}</p>
    </>
  );
}
