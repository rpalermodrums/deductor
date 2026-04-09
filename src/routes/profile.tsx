import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Button, Card, Chip, Field, FormGrid, Grid, Note, Stack } from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { getDefaultWorkspace } from "~/server/workspace";
import { getProfile, updateProfile } from "~/server/profile";
import {
  listGigs,
  createGig,
  updateGig as updateGigFn,
  deleteGig as deleteGigFn,
} from "~/server/gig";
import type { ProfileFields } from "~/services/workspace";
import type { Gig } from "~/services/gig";
import { LocalFlags } from "~/components/LocalFlags";
import { computeLocalFlags } from "~/services/local-flags";

const rootApi = getRouteApi("__root__");

export const Route = createFileRoute("/profile")({
  loader: async () => {
    const workspace = await getDefaultWorkspace();
    const [profile, gigList] = await Promise.all([
      getProfile({ data: { workspaceId: workspace.id } }),
      listGigs({ data: { workspaceId: workspace.id } }),
    ]);
    return { profile, gigs: gigList };
  },
  component: TaxProfilePage,
});

// ---------------------------------------------------------------------------
// Select option definitions
// ---------------------------------------------------------------------------

const TAX_YEAR_OPTIONS = [
  ["2025", "2025"],
  ["2024", "2024"],
] as const;

const FILING_STATUS_OPTIONS = [
  ["single", "Single"],
  ["mfj", "Married filing jointly"],
  ["mfs", "Married filing separately"],
  ["hoh", "Head of household"],
] as const;

const RESIDENCY_OPTIONS = [
  ["resident", "Full-year resident"],
  ["part-year", "Part-year"],
  ["nonresident", "Nonresident"],
] as const;

const SELF_EMPLOYED_OPTIONS = [
  ["yes", "Yes"],
  ["partly", "Part of the year"],
  ["no", "No"],
] as const;

const HOME_BASE_OPTIONS = [
  ["nyc", "NYC"],
  ["outside-nyc", "Outside NYC"],
  ["none", "No clear base"],
  ["unsure", "Not sure"],
] as const;

const YES_NO_UNSURE_OPTIONS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["unsure", "Unsure"],
] as const;

const OUTSIDE_US_OPTIONS = [
  ["none", "None"],
  ["some", "Some of the year"],
  ["most", "Most of the year"],
] as const;

const HOME_OFFICE_OPTIONS = [
  ["yes", "Yes"],
  ["possible", "Maybe"],
  ["no", "No"],
  ["unknown", "Unknown"],
] as const;

// ---------------------------------------------------------------------------
// Debounce delay (ms)
// ---------------------------------------------------------------------------

const SAVE_DELAY_MS = 600;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function TaxProfilePage() {
  const { workspace } = rootApi.useLoaderData();
  const loaderData = Route.useLoaderData();
  const profile = loaderData.profile;
  const { addToast } = useToast();

  // Local form state seeded from the loader
  const [form, setForm] = useState<ProfileFields>({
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
    (updates: Partial<ProfileFields>) => {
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
    (field: keyof ProfileFields, value: string | number) => {
      setForm((prev) => ({ ...prev, [field]: value }));
      persistUpdate({ [field]: value });
    },
    [persistUpdate],
  );

  const localFlags = useMemo(() => computeLocalFlags(form), [form]);

  return (
    <Stack gap={20}>
      {/* Header card */}
      <Card>
        <div className="eyebrow">Tax profile</div>
        <h2>Set the facts before the rules.</h2>
        <p className="muted">
          The review engine uses this profile to decide which questions to ask
          and which local overlays to flag.
        </p>
      </Card>

      {/* Form card */}
      <Card>
        <FormGrid>
          <SelectField
            label="Tax year"
            value={String(form.taxYear)}
            options={TAX_YEAR_OPTIONS}
            onChange={(v) => handleChange("taxYear", Number(v))}
          />
          <SelectField
            label="Filing status"
            value={form.filingStatus}
            options={FILING_STATUS_OPTIONS}
            onChange={(v) => handleChange("filingStatus", v)}
          />
          <SelectField
            label="NY residency"
            value={form.nyResidency}
            options={RESIDENCY_OPTIONS}
            onChange={(v) => handleChange("nyResidency", v)}
          />
          <SelectField
            label="NYC residency"
            value={form.nycResidency}
            options={RESIDENCY_OPTIONS}
            onChange={(v) => handleChange("nycResidency", v)}
          />
          <SelectField
            label="Self-employed"
            value={form.selfEmployed}
            options={SELF_EMPLOYED_OPTIONS}
            onChange={(v) => handleChange("selfEmployed", v)}
          />
          <SelectField
            label="Home base"
            value={form.homeBase}
            options={HOME_BASE_OPTIONS}
            onChange={(v) => handleChange("homeBase", v)}
          />
          <SelectField
            label="Maintained a regular home base?"
            value={form.maintainedHomeBase}
            options={YES_NO_UNSURE_OPTIONS}
            onChange={(v) => handleChange("maintainedHomeBase", v)}
          />
          <SelectField
            label="Outside the U.S."
            value={form.outsideUS}
            options={OUTSIDE_US_OPTIONS}
            onChange={(v) => handleChange("outsideUS", v)}
          />
          <SelectField
            label="Possible home office?"
            value={form.homeOffice}
            options={HOME_OFFICE_OPTIONS}
            onChange={(v) => handleChange("homeOffice", v)}
          />
          <SelectField
            label="Business carried on in NYC?"
            value={form.businessInNYC}
            options={YES_NO_UNSURE_OPTIONS}
            onChange={(v) => handleChange("businessInNYC", v)}
          />
          <SelectField
            label="Business carried on in MCTD?"
            value={form.businessInMCTD}
            options={YES_NO_UNSURE_OPTIONS}
            onChange={(v) => handleChange("businessInMCTD", v)}
          />

          {/* Number inputs */}
          <Field label="Gross business income">
            <input
              type="number"
              step={1000}
              value={form.grossBusinessIncome}
              onChange={(e) =>
                handleChange(
                  "grossBusinessIncome",
                  Number(e.target.value) || 0,
                )
              }
            />
            <span className="muted tiny">
              Enter dollars. These local tax screens are only high-level prompts
              in the demo.
            </span>
          </Field>
          <Field label="MCTD allocated income">
            <input
              type="number"
              step={1000}
              value={form.mctdIncome}
              onChange={(e) =>
                handleChange("mctdIncome", Number(e.target.value) || 0)
              }
            />
            <span className="muted tiny">
              Enter dollars allocated to the MCTD / commuter district in the
              demo.
            </span>
          </Field>

          {/* Notes - full width */}
          <Field label="Notes" style={{ gridColumn: "1 / -1" }}>
            <textarea
              value={form.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
            />
          </Field>
        </FormGrid>
      </Card>

      {/* Bottom two-column grid */}
      <Grid cols={2} gap={16}>
        <Card>
          <div className="eyebrow">Why this matters</div>
          <Note variant="info">
            Travel and lodging are not judged safely from merchant names alone.
            The product needs a home-base/tax-home interview and a trip-level
            review screen because long foreign stays can look like travel,
            temporary work, or ordinary living depending on facts.
          </Note>
        </Card>
        <Card>
          <div className="eyebrow">Live flags</div>
          <LocalFlags flags={localFlags} />
        </Card>
      </Grid>

      {/* Business / Gig Profiles */}
      <GigProfilesSection
        workspaceId={workspace.id}
        initialGigs={loaderData.gigs}
      />
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// GigProfilesSection
// ---------------------------------------------------------------------------

type GigFormData = {
  name: string;
  clientName: string;
  ein: string;
  industry: string;
  notes: string;
};

const EMPTY_GIG_FORM: GigFormData = {
  name: "",
  clientName: "",
  ein: "",
  industry: "",
  notes: "",
};

function GigProfilesSection({
  workspaceId,
  initialGigs,
}: Readonly<{
  workspaceId: string;
  initialGigs: Gig[];
}>) {
  const { addToast } = useToast();
  const [gigList, setGigList] = useState<Gig[]>(initialGigs);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<GigFormData>(EMPTY_GIG_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setFormData(EMPTY_GIG_FORM);
    setEditingId(null);
    setShowForm(false);
  }, []);

  const handleSave = useCallback(async () => {
    if (!formData.name.trim()) {
      addToast("Gig name is required", "bad");
      return;
    }

    try {
      if (editingId) {
        const updated = await updateGigFn({
          data: {
            id: editingId,
            name: formData.name.trim(),
            clientName: formData.clientName.trim(),
            ein: formData.ein.trim() || null,
            industry: formData.industry.trim() || null,
            notes: formData.notes.trim(),
          },
        });
        setGigList((prev) =>
          prev.map((g) => (g.id === editingId ? updated : g)),
        );
        addToast("Gig updated", "good");
      } else {
        const created = await createGig({
          data: {
            workspaceId,
            name: formData.name.trim(),
            clientName: formData.clientName.trim(),
            ein: formData.ein.trim() || undefined,
            industry: formData.industry.trim() || undefined,
            notes: formData.notes.trim(),
          },
        });
        setGigList((prev) => [...prev, created]);
        addToast("Gig added", "good");
      }
      resetForm();
    } catch {
      addToast("Failed to save gig", "bad");
    }
  }, [formData, editingId, workspaceId, addToast, resetForm]);

  const handleEdit = useCallback((gig: Gig) => {
    setFormData({
      name: gig.name,
      clientName: gig.clientName,
      ein: gig.ein ?? "",
      industry: gig.industry ?? "",
      notes: gig.notes,
    });
    setEditingId(gig.id);
    setShowForm(true);
  }, []);

  const handleDelete = useCallback(
    async (gig: Gig) => {
      try {
        await deleteGigFn({ data: { id: gig.id, workspaceId } });
        setGigList((prev) => prev.filter((g) => g.id !== gig.id));
        if (editingId === gig.id) {
          resetForm();
        }
        addToast("Gig deleted", "good");
      } catch {
        addToast("Failed to delete gig", "bad");
      }
    },
    [workspaceId, editingId, addToast, resetForm],
  );

  const handleToggleActive = useCallback(
    async (gig: Gig) => {
      try {
        const updated = await updateGigFn({
          data: { id: gig.id, isActive: !gig.isActive },
        });
        setGigList((prev) =>
          prev.map((g) => (g.id === gig.id ? updated : g)),
        );
      } catch {
        addToast("Failed to update gig", "bad");
      }
    },
    [addToast],
  );

  return (
    <Card>
      <div className="eyebrow">Business / Gig Profiles</div>
      <h3 style={{ margin: "4px 0 8px" }}>Your income sources</h3>
      <p className="muted" style={{ marginBottom: 16 }}>
        Add each self-employment gig or client. Claims can be tagged to specific
        gigs for cleaner Schedule C breakdown.
      </p>

      {/* Gig list */}
      {gigList.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          {gigList.map((gig) => (
            <div
              key={gig.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 12px",
                border: "2px solid var(--line)",
                borderRadius: "var(--radius)",
                background: gig.isActive ? "var(--panel)" : "var(--bg)",
                opacity: gig.isActive ? 1 : 0.6,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{gig.name}</div>
                  {gig.clientName && (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {gig.clientName}
                    </span>
                  )}
                </div>
                {gig.industry && (
                  <Chip variant="default">{gig.industry}</Chip>
                )}
                <Chip variant={gig.isActive ? "good" : "default"}>
                  {gig.isActive ? "Active" : "Inactive"}
                </Chip>
              </div>
              <div style={{ display: "flex", gap: 6, marginLeft: 12 }}>
                <Button
                  size="small"
                  variant="ghost"
                  onClick={() => handleToggleActive(gig)}
                  title={gig.isActive ? "Deactivate" : "Activate"}
                >
                  {gig.isActive ? "Pause" : "Resume"}
                </Button>
                <Button
                  size="small"
                  variant="ghost"
                  onClick={() => handleEdit(gig)}
                >
                  Edit
                </Button>
                <Button
                  size="small"
                  variant="bad"
                  onClick={() => handleDelete(gig)}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inline form */}
      {showForm ? (
        <div
          style={{
            padding: 16,
            border: "2px solid var(--line)",
            borderRadius: "var(--radius)",
            background: "var(--bg)",
          }}
        >
          <FormGrid>
            <Field label="Gig name">
              <input
                type="text"
                placeholder="e.g., Freelance Design"
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </Field>
            <Field label="Client / business name">
              <input
                type="text"
                placeholder="e.g., Acme Corp"
                value={formData.clientName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    clientName: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="EIN (optional)">
              <input
                type="text"
                placeholder="XX-XXXXXXX"
                value={formData.ein}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, ein: e.target.value }))
                }
              />
            </Field>
            <Field label="Industry (optional)">
              <input
                type="text"
                placeholder="e.g., Software Consulting"
                value={formData.industry}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    industry: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Notes" style={{ gridColumn: "1 / -1" }}>
              <textarea
                value={formData.notes}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, notes: e.target.value }))
                }
              />
            </Field>
          </FormGrid>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 12,
              justifyContent: "flex-end",
            }}
          >
            <Button variant="ghost" onClick={resetForm}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {editingId ? "Update gig" : "Save gig"}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="default" onClick={() => setShowForm(true)}>
          + Add gig
        </Button>
      )}
    </Card>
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
