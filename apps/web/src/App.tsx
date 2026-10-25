import { limits } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

export function App() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-semibold text-primary dark:text-foreground">
        {t('common:appName')}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {t('common:placeholder.status', { count: Object.keys(limits).length })}
      </p>
    </main>
  );
}
