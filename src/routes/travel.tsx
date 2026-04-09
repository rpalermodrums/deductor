import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import { Card, Chip, EmptyState, Field, FormGrid, Stack, Button, Divider } from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { getDefaultWorkspace } from "~/server/workspace";
import { listTrips, updateTrip } from "~/server/trip";
import { listClaims } from "~/server/claim";
import { formatMoney } from "~/lib/format";
import type { Trip } from "~/services/trip";
import type { Claim } from "~/services/claim";

export const Route = createFileRoute("/travel")({
  loader: async () => {
    const workspace = await getDefaultWorkspace();
    const [tripList, claimList] = await Promise.all([
      listTrips({ data: { workspaceId: workspace.id } }),
      listClaims({ data: { workspaceId: workspace.id } }),
    ]);
    return { trips: tripList, claims: claimList };
  },
  component: TravelReviewPage,
});

// ---------------------------------------------------------------------------
// Select option definitions
// ---------------------------------------------------------------------------

const PURPOSE_OPTIONS = [
  ["business", "Business"],
  ["mixed", "Mixed"],
  ["personal", "Personal"],
  ["unclear", "Unclear"],
] as const;

const YES_NO_UNSURE_OPTIONS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["unsure", "Unsure"],
] as const;

const STATUS_OPTIONS = [
  ["needs-review", "Needs review"],
  ["mostly-clear", "Mostly clear"],
  ["blocked", "Blocked"],
  ["done", "Done"],
] as const;

// ---------------------------------------------------------------------------
// Chip variant mapping
// ---------------------------------------------------------------------------

const PURPOSE_CHIP_VARIANT: Record<string, "default" | "good" | "warn" | "bad" | "info"> = {
  business: "good",
  mixed: "default",
  personal: "info",
  unclear: "warn",
};

const STATUS_CHIP_VARIANT: Record<string, "default" | "good" | "warn" | "bad" | "info"> = {
  "needs-review": "warn",
  "mostly-clear": "info",
  blocked: "bad",
  done: "good",
};

// ---------------------------------------------------------------------------
// Debounce delay (ms)
// ---------------------------------------------------------------------------

const SAVE_DELAY_MS = 600;

// ---------------------------------------------------------------------------
// Trip form fields (editable subset)
// ---------------------------------------------------------------------------

type TripFormFields = {
  readonly primaryPurpose: string;
  readonly taxHomeMaintained: string;
  readonly businessDays: number;
  readonly personalDays: number;
  readonly duplicateLivingCosts: string;
  readonly status: string;
  readonly notes: string;
};

function tripToForm(trip: Trip): TripFormFields {
  return {
    primaryPurpose: trip.primaryPurpose,
    taxHomeMaintained: trip.taxHomeMaintained,
    businessDays: trip.businessDays,
    personalDays: trip.personalDays,
    duplicateLivingCosts: trip.duplicateLivingCosts,
    status: trip.status,
    notes: trip.notes,
  };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function TravelReviewPage() {
  const { trips, claims } = Route.useLoaderData();
  const { addToast } = useToast();

  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    trips.length > 0 ? trips[0].id : null,
  );

  // Keep a mutable map of form state per trip so switching trips preserves edits
  const [formMap, setFormMap] = useState<Record<string, TripFormFields>>(() => {
    const map: Record<string, TripFormFields> = {};
    for (const trip of trips) {
      map[trip.id] = tripToForm(trip);
    }
    return map;
  });

  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null;
  const form = selectedTripId ? formMap[selectedTripId] : null;

  // Claims linked to the selected trip
  const linkedClaims = selectedTripId
    ? claims.filter((c) => c.tripId === selectedTripId)
    : [];

  // Debounced save
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistUpdate = useCallback(
    (tripId: string, updates: Partial<TripFormFields>) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(async () => {
        try {
          await updateTrip({ data: { id: tripId, updates } });
          addToast("Trip saved", "good");
        } catch {
          addToast("Save failed", "bad");
        }
      }, SAVE_DELAY_MS);
    },
    [addToast],
  );

  const handleChange = useCallback(
    (field: keyof TripFormFields, value: string | number) => {
      if (!selectedTripId) return;
      setFormMap((prev) => ({
        ...prev,
        [selectedTripId]: { ...prev[selectedTripId], [field]: value },
      }));
      persistUpdate(selectedTripId, { [field]: value });
    },
    [selectedTripId, persistUpdate],
  );

  return (
    <Stack gap={20}>
      {/* Header card */}
      <Card>
        <div className="eyebrow">Travel review</div>
        <h2 style={{ fontFamily: 'var(--font-display)' }}>
          Trip-level questions drive travel treatment.
        </h2>
        <p className="muted">
          Each trip needs a primary purpose, day counts, and a tax-home answer
          before the deduction engine can score travel claims. Select a trip on
          the left and fill in the facts on the right.
        </p>
      </Card>

      {/* Two-column grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: '0.8fr 1.2fr',
          gap: 16,
          alignItems: "start",
        }}
      >
        {/* Left: Trip list */}
        <Card>
          <div className="eyebrow" style={{ marginBottom: 12 }}>Trips</div>
          {trips.length === 0 ? (
            <EmptyState
              message="No trips imported yet."
              hint="Import travel data from a Gmail account on the Sources page to populate trips here."
            />
          ) : (
            <Stack gap={8}>
              {trips.map((trip) => {
                const claimCount = claims.filter((c) => c.tripId === trip.id).length;
                const isActive = trip.id === selectedTripId;
                // Use form state if available (so chip reflects edits)
                const currentForm = formMap[trip.id];
                const purpose = currentForm?.primaryPurpose ?? trip.primaryPurpose;
                const status = currentForm?.status ?? trip.status;

                return (
                  <div
                    key={trip.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTripId(trip.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedTripId(trip.id);
                      }
                    }}
                    style={{
                      padding: "12px 14px",
                      border: isActive
                        ? "3px solid var(--ink)"
                        : "2px solid var(--line)",
                      borderRadius: "var(--radius)",
                      background: isActive
                        ? 'var(--accent-bg)'
                        : 'var(--panel)',
                      cursor: "pointer",
                      boxShadow: isActive ? 'var(--shadow-sm)' : '1px 1px 0 var(--line)',
                      transition: "transform 0.1s, box-shadow 0.1s",
                    }}
                  >
                    <strong>{trip.title}</strong>
                    <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                      {trip.startDate} &rarr; {trip.endDate}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 6,
                        marginTop: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <Chip variant={PURPOSE_CHIP_VARIANT[purpose] ?? "default"}>
                        {purpose}
                      </Chip>
                      <Chip variant={STATUS_CHIP_VARIANT[status] ?? "warn"}>
                        {status}
                      </Chip>
                      <Chip variant="info">
                        {claimCount} {claimCount === 1 ? "claim" : "claims"}
                      </Chip>
                    </div>
                  </div>
                );
              })}
            </Stack>
          )}
        </Card>

        {/* Right: Trip editor */}
        <Card>
          {selectedTrip && form ? (
            <Stack gap={16}>
              <div>
                <div className="eyebrow">Selected trip</div>
                <h3
                  style={{
                    margin: '4px 0 0',
                    fontFamily: 'var(--font-display)',
                  }}
                >
                  {selectedTrip.title}
                </h3>
                <div className="muted" style={{ fontSize: 13 }}>
                  {selectedTrip.origin} &rarr; {selectedTrip.destination}
                  {" | "}
                  {selectedTrip.startDate} &rarr; {selectedTrip.endDate}
                </div>
              </div>

              {/* Trip facts */}
              <div>
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  Trip facts
                </div>
                <FormGrid>
                  <SelectField
                    label="Primary purpose"
                    value={form.primaryPurpose}
                    options={PURPOSE_OPTIONS}
                    onChange={(v) => handleChange('primaryPurpose', v)}
                  />
                  <div />
                  <Field label="Business days">
                    <input
                      type="number"
                      min={0}
                      value={form.businessDays}
                      onChange={(e) =>
                        handleChange(
                          'businessDays',
                          Number(e.target.value) || 0,
                        )
                      }
                    />
                  </Field>
                  <Field label="Personal days">
                    <input
                      type="number"
                      min={0}
                      value={form.personalDays}
                      onChange={(e) =>
                        handleChange(
                          'personalDays',
                          Number(e.target.value) || 0,
                        )
                      }
                    />
                  </Field>
                </FormGrid>
              </div>

              <Divider />

              {/* IRS questions */}
              <div>
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  IRS fact questions
                </div>
                <FormGrid>
                  <SelectField
                    label="Maintained tax home?"
                    value={form.taxHomeMaintained}
                    options={YES_NO_UNSURE_OPTIONS}
                    onChange={(v) => handleChange('taxHomeMaintained', v)}
                  />
                  <SelectField
                    label="Duplicate living costs?"
                    value={form.duplicateLivingCosts}
                    options={YES_NO_UNSURE_OPTIONS}
                    onChange={(v) =>
                      handleChange('duplicateLivingCosts', v)
                    }
                  />
                </FormGrid>
              </div>

              <Divider />

              {/* Status & notes */}
              <div>
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  Review status
                </div>
                <FormGrid>
                  <SelectField
                    label="Status"
                    value={form.status}
                    options={STATUS_OPTIONS}
                    onChange={(v) => handleChange('status', v)}
                  />
                  <div />
                  <Field
                    label="Notes"
                    style={{ gridColumn: '1 / -1' }}
                  >
                    <textarea
                      value={form.notes}
                      onChange={(e) =>
                        handleChange('notes', e.target.value)
                      }
                    />
                  </Field>
                </FormGrid>
              </div>

              {/* Linked claims */}
              <Divider />
              <div className="eyebrow">Linked claims</div>
              {linkedClaims.length === 0 ? (
                <EmptyState
                  message="No claims linked to this trip."
                  hint="Claims are linked automatically when import data includes a trip reference."
                />
              ) : (
                <Stack gap={6}>
                  {linkedClaims.map((claim) => (
                    <LinkedClaimRow key={claim.id} claim={claim} />
                  ))}
                </Stack>
              )}
            </Stack>
          ) : (
            <EmptyState
              message="Select a trip to edit."
              hint="Click a trip on the left to view and edit its details."
            />
          )}
        </Card>
      </div>
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Linked claim row
// ---------------------------------------------------------------------------

function LinkedClaimRow({ claim }: Readonly<{ claim: Claim }>) {
  const category = claim.finalCategory ?? claim.suggestedCategory;
  const gross = formatMoney(claim.amountMinor);
  const deductible = formatMoney(
    Math.round(claim.amountMinor * (claim.businessUsePercent / 100)),
  );

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 12px',
        border: '2px solid var(--line)',
        borderRadius: 'var(--radius)',
        background: 'var(--panel)',
        boxShadow: 'var(--shadow-sm)',
        fontSize: 13,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700 }}>{claim.title}</div>
        <span className="muted">{category}</span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <span className="muted">
          {gross} gross / {deductible} deductible
        </span>
        <Button size="small" variant="ghost" onClick={() => window.location.assign("/review")}>
          Open claim
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SelectField helper (matches profile page pattern)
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
