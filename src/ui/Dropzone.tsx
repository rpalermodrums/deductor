import { useCallback, type HTMLAttributes, type ReactNode } from "react";

interface DropzoneProps extends HTMLAttributes<HTMLDivElement> {
  readonly children?: ReactNode;
}

export function Dropzone({ children, style, onClick, ...rest }: DropzoneProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.key === "Enter" || e.key === " ") && onClick) {
        e.preventDefault();
        onClick(e as unknown as React.MouseEvent<HTMLDivElement>);
      }
    },
    [onClick],
  );

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Upload area: drop files here or press Enter to browse"
      onClick={onClick}
      onKeyDown={handleKeyDown}
      style={{
        background: "var(--panel-2)",
        border: "4px dashed var(--line)",
        borderRadius: "var(--radius)",
        padding: 32,
        textAlign: "center",
        cursor: "pointer",
        ...style,
      }}
      {...rest}
    >
      {children ?? (
        <div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              marginBottom: 4,
            }}
          >
            Drop files here
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>
            or click to browse
          </div>
        </div>
      )}
    </div>
  );
}
