import { useQuery } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { searchSkills } from '@/features/profile/api';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

const SUGGEST_DELAY_MS = 250;

/**
 * Skills (PP1.3-S08, D-260): free text with suggestions of skills others use (GET /skills, 250 ms
 * after typing, through the browser's suggestion list). Enter adds; Backspace in an empty field
 * removes the last; each chip has a remove button. Offline, typing a new skill still works.
 */
export function SkillAutocomplete({
  id,
  value,
  onChange,
  max,
}: {
  id: string;
  value: readonly string[];
  onChange: (skills: string[]) => void;
  max: number;
}) {
  const { t } = useTranslation(['profile']);
  const listId = useId();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const full = value.length >= max;

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), SUGGEST_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const suggestions = useQuery({
    queryKey: ['skills', query],
    queryFn: ({ signal }) => searchSkills(query, signal),
    enabled: query.length > 0,
    staleTime: 60_000,
    retry: false,
  });

  const add = () => {
    const skill = text.trim().replace(/\s+/g, ' ');
    const taken = value.some((s) => s.toLowerCase() === skill.toLowerCase());
    if (skill && !taken && !full) onChange([...value, skill]);
    setText('');
  };

  return (
    <div>
      <Input
        id={id}
        list={listId}
        value={text}
        disabled={full}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            add();
          } else if (event.key === 'Backspace' && text === '' && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
      />
      <datalist id={listId}>
        {(suggestions.data ?? []).map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
        {t('profile:picker.skills.hint')}
      </p>
      {value.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {value.map((skill) => (
            <li
              key={skill}
              className="inline-flex min-h-11 items-center gap-1 rounded-full border border-primary bg-accent pr-1 pl-4 text-sm"
            >
              {skill}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 rounded-full"
                aria-label={t('profile:picker.remove', { name: skill })}
                onClick={() => onChange(value.filter((s) => s !== skill))}
              >
                <XIcon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="mt-2 text-sm text-muted-foreground empty:hidden">
        {full ? t('profile:picker.skills.capReached', { count: max }) : null}
      </p>
    </div>
  );
}
