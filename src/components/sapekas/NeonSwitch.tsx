interface NeonSwitchProps {
  checked: boolean;
  pending?: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}

export function NeonSwitch({
  checked,
  pending = false,
  disabled = false,
  label,
  onChange,
}: NeonSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || pending}
      onClick={onChange}
      style={
        pending
          ? undefined
          : {
              backgroundColor: checked
                ? 'var(--switch-track-on)'
                : 'var(--switch-track-off)',
              borderColor: checked
                ? 'var(--switch-border-on)'
                : 'var(--switch-border-off)',
            }
      }
      className={`relative inline-flex h-[26px] w-[46px] shrink-0 cursor-pointer items-center rounded-full border transition-all duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-primary)] disabled:cursor-wait ${
        pending
          ? 'border-amber-500/60 bg-amber-500/20'
          : checked
          ? 'shadow-[0_0_14px_rgba(139,44,245,0.45)]'
          : ''
      }`}
    >
      <span
        aria-hidden="true"
        style={
          pending
            ? undefined
            : {
                backgroundColor: checked
                  ? 'var(--switch-thumb-on)'
                  : 'var(--switch-thumb-off)',
              }
        }
        className={`inline-block h-[18px] w-[18px] transform rounded-full shadow-sm transition-transform duration-200 ${
          pending
            ? 'translate-x-[13px] bg-amber-400'
            : checked
            ? 'translate-x-[23px]'
            : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}
