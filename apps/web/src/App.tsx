import { limits } from '@ayoungvest/shared';

// TODO(M0.3): move these strings to the translation files and render them with t().
const TITLE = 'AyoungVest';
const STATUS = `Web app skeleton — shared package loaded (limits keys: ${Object.keys(limits).length})`;

export function App() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-semibold text-primary dark:text-foreground">{TITLE}</h1>
      <p className="mt-2 text-muted-foreground">{STATUS}</p>
    </main>
  );
}
