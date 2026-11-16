'use client';

export interface ProgressItem {
  title: string;
  desc?: string;
}

/**
 * Vertical progress list. `done` = number of finished items; the next one is shown as the current step.
 */
export function ProgressList({ items, done }: { items: ProgressItem[]; done: number }) {
  return (
    <ol>
      {items.map((item, i) => {
        const isDone = i < done;
        const isCurrent = i === done;
        const dot = isDone
          ? 'bg-status-success border-status-success'
          : isCurrent
            ? 'bg-accent-primary/10 text-accent-primary border-accent-primary'
            : 'bg-primary-bg text-text-secondary border-border-default';
        return (
          <li key={item.title} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={'w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold border ' + dot}
                style={isDone ? { color: 'var(--on-accent)' } : undefined}
              >
                {isDone ? '✓' : i + 1}
              </div>
              {i < items.length - 1 && (
                <div className={'w-0.5 flex-1 min-h-[20px] ' + (isDone ? 'bg-status-success' : 'bg-border-default')} />
              )}
            </div>
            <div className="pb-5">
              <p className={'text-sm font-medium ' + (isDone || isCurrent ? 'text-text-primary' : 'text-text-secondary')}>
                {item.title}
                {isCurrent && <span className="ml-2 text-xs font-normal text-accent-primary">In progress</span>}
              </p>
              {item.desc && <p className="text-xs text-text-secondary mt-0.5">{item.desc}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
