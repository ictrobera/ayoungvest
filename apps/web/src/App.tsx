import { limits } from '@ayoungvest/shared';

// TODO(M0.3): move these strings to the translation files and render them with t().
const TITLE = 'AyoungVest';
const STATUS = `Web app skeleton — shared package loaded (limits keys: ${Object.keys(limits).length})`;

export function App() {
  return (
    <main>
      <h1>{TITLE}</h1>
      <p>{STATUS}</p>
    </main>
  );
}
