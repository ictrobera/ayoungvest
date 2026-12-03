import { cn } from '@/shared/lib/cn';

// A metric's range total (PP1.13-S04a): label, value and an optional note. Pressing it shows the
// metric's chart; the pressed tile is marked for assistive technology too. Without `onSelect` it
// is a plain figure (S04b: the median time and overdue cases have no chart).

const BOX = 'flex min-h-11 flex-col items-start gap-1 rounded-md border p-3 text-left';

export function StatTile({
  label,
  value,
  note,
  selected = false,
  onSelect,
}: {
  label: string;
  value: string;
  note?: string | undefined;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </>
  );
  if (!onSelect) return <div className={BOX}>{body}</div>;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        BOX,
        'transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        selected ? 'border-primary bg-accent' : 'hover:bg-accent',
      )}
    >
      {body}
    </button>
  );
}
