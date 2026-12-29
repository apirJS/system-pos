import { MoreVertical } from 'lucide-react';
import { useId, useRef } from 'react';

interface TableAction {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

export default function TableActions({ label, actions }: { label: string; actions: TableAction[] }) {
  const id = useId();
  const popover = useRef<HTMLDivElement>(null);

  return (
    <div className='table-actions'>
      <button
        type='button'
        popoverTarget={id}
        aria-label={label}
        className='inline-grid size-8 cursor-pointer place-items-center rounded-lg text-primary hover:bg-surface-dim focus-visible:ring-2 focus-visible:ring-accent'
      >
        <MoreVertical aria-hidden='true' className='size-4' />
      </button>
      <div ref={popover} id={id} popover='auto' role='group' aria-label={label}
        className='table-actions-popover w-36 max-w-[calc(100%-1rem)] rounded-xl border border-border bg-surface p-1 text-left shadow-premium-lg'>
        {actions.map(action => (
          <button key={action.label} type='button' disabled={action.disabled}
            className={`min-h-9 w-full cursor-pointer rounded-lg px-2.5 text-left text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${action.danger
              ? 'text-danger enabled:hover:bg-danger-container' : 'text-on-surface enabled:hover:bg-surface-hover'}`}
            onClick={() => {
              popover.current?.hidePopover();
              action.onSelect();
            }}>
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}
