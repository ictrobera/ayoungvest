import { useTranslation } from 'react-i18next';

// "Skip to main content" (PM0.3-S05, ACC-A-01): the first focusable element of every layout. It
// moves focus to `<main id="main" tabIndex={-1}>` without changing the URL (the router owns it).
export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a
      href="#main"
      onClick={(event) => {
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}
      className="sr-only rounded-md bg-background px-4 py-3 text-sm font-medium text-foreground ring-2 ring-ring focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60]"
    >
      {t('common:a11y.skipToContent')}
    </a>
  );
}
