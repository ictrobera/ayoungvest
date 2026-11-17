import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useMentionSearch } from '../hooks';
import { activeMentions, insertMention, mentionQuery, type Picked } from '../mention-text';

import { cn } from '@/shared/lib/cn';
import { Textarea } from '@/shared/ui/textarea';

// The post text box with @mentions (PP1.8-S13, NET-07, ACC-A-01). Typing "@" and a letter lists
// up to 8 members (connections first); arrows move, Enter or Tab picks, Escape closes. Picked
// people are kept beside the text (see mention-text.ts). At the per-post limit the list is
// replaced by "Mention limit reached"; the server also checks it and the daily limit.

export const MENTIONS_PER_POST = 10;
const DEBOUNCE_MS = 250;
const AUTOCOMPLETE = 'list';

export function MentionInput({
  id,
  value,
  onChange,
  picked,
  onPick,
  describedBy,
  invalid,
  rows = 5,
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  picked: Picked[];
  onPick: (person: Picked) => void;
  describedBy?: string | undefined;
  invalid?: boolean;
  rows?: number;
}) {
  const { t } = useTranslation(['feed']);
  const listId = useId();
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [typing, setTyping] = useState<{ start: number; q: string; caret: number } | null>(null);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setQ(typing?.q ?? ''), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typing?.q]);
  const atLimit = activeMentions(value, picked).length >= MENTIONS_PER_POST;
  const search = useMentionSearch(typing && !atLimit ? q : '');
  const people = typing && !atLimit && q ? (search.data ?? []) : [];
  const open = people.length > 0;

  const track = (text: string, caret: number) => {
    const found = mentionQuery(text, caret);
    setTyping(found && { ...found, caret });
    setActive(0);
  };
  const choose = (index: number) => {
    const person = people[index];
    if (!person || !typing) return;
    const next = insertMention(value, typing.start, typing.caret, person.displayName);
    onPick({ id: person.id, name: person.displayName });
    onChange(next.text);
    setTyping(null);
    requestAnimationFrame(() => boxRef.current?.setSelectionRange(next.caret, next.caret));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const by = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + by + people.length) % people.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setTyping(null);
    }
  };

  return (
    <div className="relative flex flex-col gap-1">
      <Textarea
        ref={boxRef}
        id={id}
        rows={rows}
        value={value}
        role="combobox"
        aria-autocomplete={AUTOCOMPLETE}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onChange={(event) => {
          onChange(event.target.value);
          track(event.target.value, event.target.selectionStart);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setTyping(null)}
      />
      {typing && atLimit && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('feed:composer.mentionLimit')}
        </p>
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('feed:composer.mentionSuggestions')}
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-md border bg-popover p-1 shadow-md"
        >
          {people.map((person, index) => (
            <li
              key={person.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps the focus in the text box (a blur would close the list first).
              onMouseDown={(event) => {
                event.preventDefault();
                choose(index);
              }}
              className={cn(
                'flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-sm',
                index === active && 'bg-accent text-accent-foreground',
              )}
            >
              {person.displayName}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
