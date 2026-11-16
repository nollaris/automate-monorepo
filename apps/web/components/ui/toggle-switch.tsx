import React from "react";

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
  size?: "sm" | "md";
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  activeLabel,
  inactiveLabel,
  size = "md",
}) => {
  const isSm = size === "sm";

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
          isSm ? "h-4 w-7" : "h-5 w-9"
        } shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-150 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#2f5bea]/30 disabled:opacity-50 disabled:cursor-not-allowed ${
          checked ? "bg-[#1f8f5f]" : "bg-[#e2e2dc] dark:bg-[#283244]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block ${
            isSm ? "h-3 w-3" : "h-4 w-4"
          } transform rounded-full bg-white shadow-xs ring-0 transition duration-150 ease-in-out ${
            checked
              ? isSm
                ? "translate-x-3"
                : "translate-x-4"
              : "translate-x-0.5"
          }`}
        />
      </button>
      {(activeLabel || inactiveLabel) && (
        <span className="text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6] select-none">
          {checked ? activeLabel : inactiveLabel}
        </span>
      )}
    </div>
  );
};
