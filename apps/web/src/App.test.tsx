import i18next from 'i18next';
import { renderToString } from 'react-dom/server';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { beforeAll, describe, expect, it } from 'vitest';

import common from '../../../packages/shared/locales/en/common.json';

import { App } from './App';

beforeAll(async () => {
  await i18next.use(initReactI18next).init({
    lng: 'en',
    resources: { en: { common } },
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });
});

describe('App', () => {
  it('renders the placeholder title and the shared-import marker from common.json', () => {
    const html = renderToString(
      <I18nextProvider i18n={i18next}>
        <App />
      </I18nextProvider>,
    );

    expect(html).toContain('AyoungVest');
    expect(html).toContain('shared package loaded (limits keys: 2)');
  });
});
