import { ROLES } from '@ayoungvest/shared/vocab';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import vocab from '../../../../../packages/shared/locales/en/vocab.json';
import { renderApp, setupAppTest } from '../../test/render-app';

import { CountrySelect } from './CountrySelect';
import { LanguagePicker, type SpokenLanguage } from './LanguagePicker';
import { SkillAutocomplete } from './SkillAutocomplete';
import { TagPicker } from './TagPicker';

// Profile pickers (PP1.3-S08, D-256, D-260): selection, caps, keyboard and readable names.

const ROLES_LEGEND = 'Your roles';
const LANGUAGES_LEGEND = 'Languages you speak';

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** A picker with its own state, as a form would hold it. */
function Stateful<T>({
  initial,
  render,
}: {
  initial: T;
  render: (v: T, set: (v: T) => void) => React.ReactNode;
}) {
  const [value, setValue] = useState(initial);
  return <>{render(value, setValue)}</>;
}
const pressed = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}$`) }).getAttribute('aria-pressed');

describe('TagPicker', () => {
  const roleLabel = (code: string) => (vocab.roles as Record<string, string>)[code]!;
  const renderRoles = (max = 15) =>
    renderApp(
      <Stateful<string[]>
        initial={[]}
        render={(value, set) => (
          <TagPicker
            legend={ROLES_LEGEND}
            options={ROLES}
            label={roleLabel}
            value={value}
            onChange={set}
            max={max}
          />
        )}
      />,
    );

  it('is a labelled group of toggle chips with readable labels', () => {
    renderRoles();
    const group = screen.getByRole('group', { name: ROLES_LEGEND });
    expect(within(group).getAllByRole('button')).toHaveLength(ROLES.length);
    expect(pressed('Founder')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Founder' }));
    expect(pressed('Founder')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Founder' }));
    expect(pressed('Founder')).toBe('false');
  });

  it('at the cap the other chips are disabled and the limit is announced', () => {
    renderRoles(2);
    fireEvent.click(screen.getByRole('button', { name: 'Founder' }));
    fireEvent.click(screen.getByRole('button', { name: 'Student' }));
    expect(screen.getByRole('status').textContent).toBe('You can choose up to 2.');
    expect(screen.getByRole('button', { name: 'Mentor' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Founder' }).hasAttribute('disabled')).toBe(false);
  });
});

describe('CountrySelect', () => {
  it('lists Ethiopia first, then countries by name, with a "Not set" choice', () => {
    const onChange = vi.fn();
    renderApp(<CountrySelect id="country" value={null} onChange={onChange} />);
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options.slice(0, 3)).toEqual(['Not set', 'Ethiopia', 'Afghanistan']);
    expect(options).toHaveLength(250);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'KE' } });
    expect(onChange).toHaveBeenCalledWith('KE');
  });
});

describe('LanguagePicker', () => {
  const renderLanguages = (initial: SpokenLanguage[] = [], max = 15) => {
    const spy = vi.fn();
    renderApp(
      <Stateful<SpokenLanguage[]>
        initial={initial}
        render={(value, set) => (
          <LanguagePicker
            legend={LANGUAGES_LEGEND}
            value={value}
            onChange={(next) => {
              spy(next);
              set(next);
            }}
            max={max}
          />
        )}
      />,
    );
    return spy;
  };

  it('shows common languages by name, adds one with a level and removes it', () => {
    const spy = renderLanguages();
    expect(screen.getByRole('button', { name: 'Amharic' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Afaan Oromoo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sidamo' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Amharic' }));
    fireEvent.change(screen.getByLabelText('Level for Amharic'), { target: { value: 'native' } });
    expect(spy).toHaveBeenLastCalledWith([{ code: 'am', proficiency: 'native' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Amharic' }));
    expect(spy).toHaveBeenLastCalledWith([]);
  });

  it('adds any other language by its name (Enter), ignoring unknown names', () => {
    const spy = renderLanguages();
    const search = screen.getByLabelText('Add another language');
    fireEvent.change(search, { target: { value: 'swedish' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(spy).toHaveBeenLastCalledWith([{ code: 'sv', proficiency: null }]);
    fireEvent.change(search, { target: { value: 'Klingonese' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('stops adding at the cap and says so', () => {
    renderLanguages([{ code: 'am', proficiency: null }], 1);
    expect(screen.getByRole('status').textContent).toBe('You can add up to 1 language.');
    expect(screen.getByRole('button', { name: 'Tigrinya' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByLabelText('Add another language').hasAttribute('disabled')).toBe(true);
  });
});

describe('SkillAutocomplete', () => {
  const renderSkills = (initial: string[] = [], max = 30) => {
    const spy = vi.fn();
    renderApp(
      <Stateful<string[]>
        initial={initial}
        render={(value, set) => (
          <SkillAutocomplete
            id="skills"
            value={value}
            onChange={(next) => {
              spy(next);
              set(next);
            }}
            max={max}
          />
        )}
      />,
    );
    return { spy, input: screen.getByRole('combobox') };
  };

  it('Enter adds a skill (once, any case); Backspace in an empty field removes the last', () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const { spy, input } = renderSkills();
    fireEvent.change(input, { target: { value: '  UX   design ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'ux design' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(spy).toHaveBeenLastCalledWith(['UX design']);
    expect(screen.getByRole('button', { name: 'Remove UX design' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(spy).toHaveBeenLastCalledWith([]);
  });

  it('suggests skills from the API after a short pause', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: ['Design', 'Design thinking'] }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const { input } = renderSkills();
    fireEvent.change(input, { target: { value: 'des' } });
    expect(api).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(String(api.mock.calls[0]![0])).toContain('/skills?q=des');
    const list = document.getElementById(input.getAttribute('list')!)!;
    await vi.waitFor(() => expect(list.querySelectorAll('option')).toHaveLength(2));
  });

  it('at the cap the field is disabled and the limit is announced', () => {
    renderSkills(['A', 'B'], 2);
    expect(screen.getByRole('status').textContent).toBe('You can add up to 2 skills.');
    expect(screen.getByRole('combobox').hasAttribute('disabled')).toBe(true);
  });
});
