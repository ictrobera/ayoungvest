import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { BannerView, type BannerViewProps } from './BannerView';

// PP1.13-S05a (D-559, D-576): the banner as people see it.

beforeAll(setupAppTest);
afterEach(cleanup);

const draw = (props: BannerViewProps) => renderApp(<BannerView {...props} />);

describe('BannerView', () => {
  it('an announcement region with the text in its language and a link opening safely', () => {
    draw({ text: 'ሰላም', lang: 'am', level: 'info', linkUrl: 'https://status.example.org' });
    const region = screen.getByRole('region', { name: 'Announcement' });
    expect(screen.getByText('ሰላም').getAttribute('lang')).toBe('am');
    const link = screen.getByRole('link', { name: 'See details' });
    expect(link.getAttribute('href')).toBe('https://status.example.org');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(region.querySelector('button')).toBeNull();
  });

  it('a close button only when it can be dismissed', () => {
    const onDismiss = vi.fn();
    draw({ text: 'Hello', lang: 'en', level: 'info', linkUrl: null, onDismiss });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
