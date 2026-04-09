import { Chip, Stack } from "~/ui";
import { formatMoney } from "~/lib/format";
import type { LocalFlags as LocalFlagsData } from "~/services/local-flags";

// ---------------------------------------------------------------------------
// Row primitive
// ---------------------------------------------------------------------------

function FlagRow({
  label,
  subtitle,
  chipLabel,
  chipVariant,
}: Readonly<{
  label: string;
  subtitle: string;
  chipLabel: string;
  chipVariant: "good" | "warn";
}>) {
  return (
    <div className="row">
      <div>
        <strong>{label}</strong>
        <div className="muted">{subtitle}</div>
      </div>
      <div>
        <Chip variant={chipVariant}>{chipLabel}</Chip>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

export function LocalFlags({ flags }: Readonly<{ flags: LocalFlagsData }>) {
  return (
    <Stack gap={8}>
      {/* Federal standard vs itemized */}
      <FlagRow
        label="Federal standard vs itemized"
        subtitle={`Current itemized total: ${formatMoney(flags.federalItemizedTotal)} · Standard baseline: ${formatMoney(flags.federalStandardAmount * 100)}`}
        chipLabel={flags.federalItemizedAhead ? "itemized ahead" : "standard ahead"}
        chipVariant={flags.federalItemizedAhead ? "good" : "warn"}
      />

      {/* NY standard vs itemized */}
      <FlagRow
        label="New York standard vs itemized"
        subtitle={`Current NY itemized total: ${formatMoney(flags.nyItemizedTotal)} · Standard baseline: ${formatMoney(flags.nyStandardAmount * 100)}`}
        chipLabel={flags.nyItemizedAhead ? "itemized ahead" : "standard ahead"}
        chipVariant={flags.nyItemizedAhead ? "good" : "warn"}
      />

      {/* NYC UBT screen */}
      <FlagRow
        label="NYC UBT screen"
        subtitle={`Gross business income: ${formatMoney(flags.grossBusinessIncome * 100)} · Threshold baseline: ${formatMoney(flags.ubtThreshold * 100)}`}
        chipLabel={
          flags.ubtPossible
            ? `possible · est. ${formatMoney(flags.ubtEstimatedMinor)}`
            : "not triggered"
        }
        chipVariant={flags.ubtPossible ? "warn" : "good"}
      />

      {/* MCTMT screen */}
      <FlagRow
        label="MCTMT screen"
        subtitle={`Allocated MCTD income: ${formatMoney(flags.mctdIncome * 100)} · Threshold baseline: ${formatMoney(flags.mctmtThreshold * 100)}`}
        chipLabel={
          flags.mctmtPossible
            ? `possible · est. ${formatMoney(flags.mctmtEstimatedMinor)}`
            : "not triggered"
        }
        chipVariant={flags.mctmtPossible ? "warn" : "good"}
      />
    </Stack>
  );
}
