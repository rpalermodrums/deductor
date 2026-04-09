import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Card, Chip, Field, FormGrid, Grid, Stack } from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { getProfile, updateProfile } from "~/server/profile";
import { getDefaultWorkspace } from "~/server/workspace";
import type { ProfileFields } from "~/services/workspace";
import { LocalFlags } from "~/components/LocalFlags";
import { computeLocalFlags } from "~/services/local-flags";

const rootApi = getRouteApi("__root__");

// ---------------------------------------------------------------------------
// Route definition
// ---------------------------------------------------------------------------

export const Route = createFileRoute("/city")({
  loader: async () => {
    const workspace = await getDefaultWorkspace();
    const profile = await getProfile({ data: { workspaceId: workspace.id } });
    const flags = computeLocalFlags(profile);
    return { profile, flags };
  },
  component: CityReviewPage,
});

// ---------------------------------------------------------------------------
// Select option definitions
// ---------------------------------------------------------------------------

const YES_NO_UNSURE_OPTIONS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["unsure", "Unsure"],
] as const;

// ---------------------------------------------------------------------------
// Debounce delay (ms)
// ---------------------------------------------------------------------------

const SAVE_DELAY_MS = 600;

// ---------------------------------------------------------------------------
// City-relevant subset of ProfileFields
// ---------------------------------------------------------------------------

type CityFormFields = Pick<
  ProfileFields,
  "grossBusinessIncome" | "mctdIncome" | "businessInNYC" | "businessInMCTD"
>;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function CityReviewPage() {
  const { workspace } = rootApi.useLoaderData();
  const loaderData = Route.useLoaderData();
  const profile = loaderData.profile;
  const { addToast } = useToast();

  // Full profile state so computeLocalFlags has everything it needs
  const [fullProfile, setFullProfile] = useState<ProfileFields>({
    taxYear: profile.taxYear,
    filingStatus: profile.filingStatus,
    nyResidency: profile.nyResidency,
    nycResidency: profile.nycResidency,
    selfEmployed: profile.selfEmployed,
    homeBase: profile.homeBase,
    maintainedHomeBase: profile.maintainedHomeBase,
    outsideUS: profile.outsideUS,
    homeOffice: profile.homeOffice,
    businessInNYC: profile.businessInNYC,
    businessInMCTD: profile.businessInMCTD,
    grossBusinessIncome: profile.grossBusinessIncome,
    mctdIncome: profile.mctdIncome,
    notes: profile.notes,
  });

  // Debounced save
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistUpdate = useCallback(
    (updates: Partial<CityFormFields>) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(async () => {
        try {
          await updateProfile({
            data: { workspaceId: workspace.id, updates },
          });
          addToast("Profile saved", "good");
        } catch {
          addToast("Save failed", "bad");
        }
      }, SAVE_DELAY_MS);
    },
    [workspace.id, addToast],
  );

  const handleChange = useCallback(
    (field: keyof CityFormFields, value: string | number) => {
      setFullProfile((prev) => ({ ...prev, [field]: value }));
      persistUpdate({ [field]: value });
    },
    [persistUpdate],
  );

  const localFlags = useMemo(() => computeLocalFlags(fullProfile), [fullProfile]);

  // Derive interpretation chips
  const ubtChip = localFlags.ubtPossible
    ? { label: "review needed", variant: "warn" as const }
    : { label: "not triggered", variant: "good" as const };

  const mctmtChip = localFlags.mctmtPossible
    ? { label: "review needed", variant: "warn" as const }
    : { label: "not triggered", variant: "good" as const };

  const nycResidencyLabel =
    fullProfile.nycResidency === "resident"
      ? "full-year resident"
      : fullProfile.nycResidency === "part-year"
        ? "part-year resident"
        : "nonresident";

  const nycResidencyVariant =
    fullProfile.nycResidency === "resident" ? ("info" as const) : ("default" as const);

  return (
    <Stack gap={20}>
      {/* Header card */}
      <Card>
        <div className="eyebrow">NY / NYC review</div>
        <h2>State and city overlays stay explicit.</h2>
        <p className="muted">
          New York layers city, commuter-district, and state obligations on the
          same income. This page surfaces the key screens so nothing slips
          through.
        </p>
      </Card>

      {/* Two-column grid: Inputs + Live result */}
      <Grid cols={2} gap={16}>
        {/* Left: Inputs card */}
        <Card>
          <div className="eyebrow">Inputs</div>
          <FormGrid>
            <Field label="Gross business income">
              <input
                type="number"
                step={1000}
                value={fullProfile.grossBusinessIncome}
                onChange={(e) =>
                  handleChange(
                    "grossBusinessIncome",
                    Number(e.target.value) || 0,
                  )
                }
              />
              <span className="muted tiny">Enter whole dollars.</span>
            </Field>
            <Field label="MCTD allocated income">
              <input
                type="number"
                step={1000}
                value={fullProfile.mctdIncome}
                onChange={(e) =>
                  handleChange("mctdIncome", Number(e.target.value) || 0)
                }
              />
              <span className="muted tiny">
                Enter dollars allocated to the MCTD.
              </span>
            </Field>
            <SelectField
              label="Business carried on in NYC?"
              value={fullProfile.businessInNYC}
              options={YES_NO_UNSURE_OPTIONS}
              onChange={(v) => handleChange("businessInNYC", v)}
            />
            <SelectField
              label="Business carried on in MCTD?"
              value={fullProfile.businessInMCTD}
              options={YES_NO_UNSURE_OPTIONS}
              onChange={(v) => handleChange("businessInMCTD", v)}
            />
          </FormGrid>
        </Card>

        {/* Right: Live result card */}
        <Card>
          <div className="eyebrow">Live result</div>
          <LocalFlags flags={localFlags} />
        </Card>
      </Grid>

      {/* Interpretation card */}
      <Card>
        <div className="eyebrow">Interpretation</div>
        <Stack gap={8}>
          <InterpretationRow
            label="NYC UBT screen"
            description="Unincorporated Business Tax applies to self-employment income earned in NYC above the threshold."
            chipLabel={ubtChip.label}
            chipVariant={ubtChip.variant}
          />
          <InterpretationRow
            label="MCTMT screen"
            description="Metropolitan Commuter Transportation Mobility Tax applies to net earnings from self-employment allocated to the MCTD."
            chipLabel={mctmtChip.label}
            chipVariant={mctmtChip.variant}
          />
          <InterpretationRow
            label="Resident return context"
            description="NYC residency status determines whether a city resident return is required in addition to the state return."
            chipLabel={nycResidencyLabel}
            chipVariant={nycResidencyVariant}
          />
        </Stack>
      </Card>
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// InterpretationRow
// ---------------------------------------------------------------------------

function InterpretationRow({
  label,
  description,
  chipLabel,
  chipVariant,
}: Readonly<{
  label: string;
  description: string;
  chipLabel: string;
  chipVariant: "good" | "warn" | "info" | "default";
}>) {
  return (
    <div className="row">
      <div>
        <strong>{label}</strong>
        <div className="muted">{description}</div>
      </div>
      <div>
        <Chip variant={chipVariant}>{chipLabel}</Chip>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SelectField helper
// ---------------------------------------------------------------------------

function SelectField({
  label,
  value,
  options,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  options: ReadonlyArray<readonly [string, string]>;
  onChange: (value: string) => void;
}>) {
  const id = `field-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <Field label={label} htmlFor={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([val, display]) => (
          <option key={val} value={val}>
            {display}
          </option>
        ))}
      </select>
    </Field>
  );
}
