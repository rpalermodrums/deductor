interface SegmentedControlProps<T extends string> {
  readonly options: readonly T[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly labels?: Partial<Record<T, string>>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  labels,
}: SegmentedControlProps<T>) {
  return (
    <div
      style={{
        display: "inline-flex",
        border: "3px solid var(--line)",
        borderRadius: "var(--radius)",
        overflow: "hidden",
      }}
    >
      {options.map((option) => {
        const isActive = option === value;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            style={{
              background: isActive ? "var(--ink)" : "var(--panel)",
              color: isActive ? "var(--panel)" : "var(--ink)",
              border: "none",
              borderRight: "2px solid var(--line)",
              padding: "6px 14px",
              fontSize: 12,
              fontWeight: 700,
              fontFamily: "var(--font)",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              cursor: "pointer",
            }}
          >
            {labels?.[option] ?? option}
          </button>
        );
      })}
    </div>
  );
}
