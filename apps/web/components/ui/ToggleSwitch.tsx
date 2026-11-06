import React from 'react';

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
  size?: 'sm' | 'md';
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  activeLabel,
  inactiveLabel,
  size = 'md'
}) => {
  const isSm = size === 'sm';

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onChange();
        }}
        className={`relative inline-flex ${
          isSm ? 'h-5 w-9' : 'h-6 w-11'
        } shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed ${
          checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`pointer-events-none inline-block ${
            isSm ? 'h-4 w-4' : 'h-5 w-5'
          } transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
            checked ? (isSm ? 'translate-x-4' : 'translate-x-5') : 'translate-x-0'
          }`}
        />
      </button>
      {(activeLabel || inactiveLabel) && (
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 select-none">
          {checked ? activeLabel : inactiveLabel}
        </span>
      )}
    </div>
  );
};

