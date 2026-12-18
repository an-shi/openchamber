import { Icon } from '@/components/icon/Icon';
import { cn } from '@/lib/utils';

export function IndexCheckbox({ checked, label, tooltip, onChange, disabled, busy }: {
  checked: boolean;
  label: string;
  tooltip: string;
  onChange: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      data-row-tooltip={tooltip}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onChange();
      }}
      className="flex size-6 shrink-0 items-center justify-center rounded hover:bg-interactive-hover focus-visible:bg-interactive-hover disabled:opacity-50"
    >
      <span className={cn(
        'flex size-3.5 items-center justify-center rounded-[4px] border',
        checked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground text-foreground',
      )}>
        {busy ? <Icon name="loader-4" className="size-3 animate-spin" /> : checked ? <Icon name="check" className="size-3" /> : null}
      </span>
    </button>
  );
}
