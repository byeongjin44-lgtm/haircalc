"use client";

/** 버튼형 단일 선택 (큰 터치 영역). 선택값이 바뀌면 onChange 호출. */
export default function ChoiceGroup<T extends string>({
  options,
  value,
  onChange,
  disabledValues = [],
  ariaLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabledValues?: readonly T[];
  ariaLabel?: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="flex gap-2">
      {options.map((option) => {
        const selected = option.value === value;
        const disabled = disabledValues.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`min-h-[48px] flex-1 rounded-xl border px-2 text-sm font-medium transition-colors disabled:opacity-30 ${
              selected
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-200 bg-white text-zinc-700 active:bg-zinc-100"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
