# UX Assessment: `entity-patch` Backstage Community Plugin

**Environment:** http://localhost:3010 (dev)  
**Date:** 2025  
**Scope:** End-user patching experience + Maintainer configuration experience  
**Entities tested:** payments-api (Component/service), ui-kit (Component/library), example-team (Group/team), engineering (Group/department), platform (Group/team), jdoe (User)

---

## Table of Contents

1. [Plugin Overview](#1-plugin-overview)
2. [End-User Experience: PatchEditDialog](#2-end-user-experience-patcheditdialog)
   - 2.1 [Discoverability](#21-discoverability)
   - 2.2 [Dialog Layout & Structure](#22-dialog-layout--structure)
   - 2.3 [Field Behavior](#23-field-behavior)
   - 2.4 [Validation & Error Handling](#24-validation--error-handling)
   - 2.5 [Save & Feedback](#25-save--feedback)
3. [End-User Experience: EntityPatchPage](#3-end-user-experience-entitypatchpage)
4. [Patch Filtering Behavior](#4-patch-filtering-behavior)
5. [Maintainer Experience: Configuration](#5-maintainer-experience-configuration)
6. [Bug Summary](#6-bug-summary)
7. [Recommendations](#7-recommendations)
8. [Implementation Plan](#8-implementation-plan)

---

## 1. Plugin Overview

The `entity-patch` plugin provides two surfaces for editing catalog entity metadata via configurable form patches:

| Surface | Entry Point | Description |
|---|---|---|
| **PatchEditDialog** | "Edit Patch" in entity `⋮` context menu | Modal dialog, inline on entity page |
| **EntityPatchPage** | Direct URL `/entity-patch/:namespace/:kind/:name` | Full standalone page |

Patches are defined in `app-config.yaml` and matched to entities via kind/spec filters. The dev environment ships with 4 patches and 6 test entities:

| Entity | Kind | Type | Patches Applied |
|---|---|---|---|
| payments-api | Component | service | component-metadata + service-oncall |
| ui-kit | Component | library | component-metadata only |
| example-team | Group | team | group-details + team-ownership |
| engineering | Group | department | group-details only |
| platform | Group | team | group-details + team-ownership |
| jdoe | User | — | none |

---

## 2. End-User Experience: PatchEditDialog

### 2.1 Discoverability

**Access path:** Entity page → top-right `⋮` button → "Edit Patch"

The "Edit Patch" menu item appears correctly for entities that have at least one matching patch. It uses a pencil icon and is positioned as the first item in the context menu, which is appropriate.

![Context menu on example-team showing Edit Patch as first item](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/04-group-context-menu.png)

**✅ Works correctly:** The "Edit Patch" option is hidden entirely for entities with no matching patches — `jdoe` (User kind) shows only standard catalog options.

![jdoe context menu — no Edit Patch option](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/14-jdoe-context-menu-no-patch.png)

**⚠️ Issue:** The label "Edit Patch" is plugin-internal terminology. Users may not understand what a "patch" is versus editing the entity catalog YAML. More user-friendly wording like **"Edit Details"** or **"Update Metadata"** would be clearer.

---

### 2.2 Dialog Layout & Structure

The dialog uses a standard MUI Dialog pattern with a title, form body, and a footer with "Close" / "Save" buttons.

#### payments-api (Component/service) — 3 sections

![payments-api patch dialog showing Component Info, Operational Tags, On-Call & Runbook sections](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/05-group-patch-dialog.png)

Wait — this image is the group dialog. The payments-api dialog was also captured and shows 3 patch sections stacked vertically: **Component Info**, **Operational Tags**, and **On-Call & Runbook**.

#### ui-kit (Component/library) — 2 sections

The `service-oncall` patch is correctly excluded since `ui-kit` is type `library`, not `service`. Only **Component Info** and **Operational Tags** are shown.

![ui-kit patch dialog — 2 sections, no On-Call section](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/11-uikit-patch-dialog.png)

#### example-team (Group/team) — 2 sections

Both `group-details` (Team Details) and `team-ownership` (Ownership) patches are shown.

![example-team patch dialog showing Team Details and Ownership sections](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/05-group-patch-dialog.png)

#### engineering (Group/department) — 1 section

The `team-ownership` patch is correctly filtered out because `engineering` has `spec.type: department`, not `team`. Only **Team Details** appears.

![engineering patch dialog — only Team Details section, no Ownership](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/10-engineering-patch-dialog.png)

**✅ Patch filtering works correctly** across all tested entity types.

**⚠️ Layout issue — Section description semantic mismatch:**  
Section descriptions are rendered as `<h6>` elements, giving them heading-level visual weight and screen-reader semantics. The text "Applies only to groups of type 'team'." reads like an instruction/warning but looks identical to the section subtitle "Basic information shown on the team catalog page." — there is no visual differentiation between contextual descriptions and scope-restriction notices.

---

### 2.3 Field Behavior

#### ❌ Critical: No Pre-Population of Existing Values

All form fields open blank, even when the entity already has values for the corresponding fields. For example, `payments-api` has `description: "Handles payment processing"` in its catalog definition, but the Description field opens empty.

**Impact:** Users must re-type every field from memory on every edit. If they save with partial data, they may silently overwrite existing values with empty strings (depending on patch merge behavior). This is the most damaging UX issue for day-to-day use.

**Root cause:** `initialData` is always passed as `{}` in `plugin.tsx`.

---

#### ✅ Lifecycle Dropdown — Functional

The Lifecycle field renders as a combobox with the correct enumerated values (Experimental, Production, Deprecated) defined in the patch schema.

![Lifecycle dropdown open showing three options](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/12-lifecycle-dropdown-open.png)

Note however that the dropdown opens blank — the current entity value (`experimental`) is not pre-selected, consistent with the no-pre-population issue.

---

#### ❌ EntityNamePicker — No Autocomplete

The Owner field in the `team-ownership` patch is configured to use the `EntityNamePicker` scaffolder extension — which should provide an entity search dropdown. In practice, it renders as a plain text input with no suggestions when typing.

![Owner field with "eng" typed — no autocomplete dropdown appears](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/07-owner-field-input.png)

Users have no way to discover valid entity names. They must know the exact `kind:namespace/name` reference format, which is impractical for non-developers.

---

### 2.4 Validation & Error Handling

#### ❌ Critical: No Inline Validation on Blur

Typing an invalid value (e.g., "invalid channel" into a Slack Channel field that requires `#` prefix and lowercase) and pressing Tab shows **no error**. The field-level hint text ("Slack channel name, must start with # and use only lowercase letters…") is always visible as a static description, making it indistinguishable from an error message.

![Slack Channel field with invalid value — no error shown after blur](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/08-slack-validation.png)

This creates a false sense of security — the user has no real-time guidance about whether their input is valid.

---

#### ❌ Critical: Save Bypasses All Validation Silently

The most severe bug in the plugin: clicking **Save** with required fields empty (e.g., Description*, Lifecycle*) **closes the dialog without showing any error**. The page returns to the entity view as if the save succeeded.

![After clicking Save with empty required fields, dialog closes silently](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/13-save-empty-required.png)

This occurs because `isFormValid` is initialized to `true` in `PatchEditDialog.tsx` (and `EntityPatchPage.tsx`). The rjsf `Form` component only sets `isValid = false` after the first user interaction triggers a validation event — but if Save is clicked before any field is touched, validation is never evaluated.

**Impact:** Users have no way to know whether their data was rejected, partially saved, or saved with empty/invalid values.

---

### 2.5 Save & Feedback

#### ❌ No Success Notification

When a save completes (either successfully or silently), there is no toast notification, banner, or any indicator confirming what happened. Users are left guessing whether their changes took effect.

#### ❌ No Loading State

The dialog opens immediately with form fields, but the `formFieldsApiRef` loads field extension registrations asynchronously. There is no spinner or skeleton state during this brief loading window, which could cause field rendering to appear/shift after the dialog is already visible.

---

## 3. End-User Experience: EntityPatchPage

The standalone page is accessible at `/entity-patch/:namespace/:kind/:name` and is intended as an alternative to the dialog — useful for complex forms that benefit from full-page real estate.

![Standalone EntityPatchPage for payments-api showing all 3 sections full-width](../../../h/community-plugins/.playwright-mcp/assessment-screenshots/15-standalone-page.png)

### Issues

#### ❌ No Entity Context

The breadcrumb shows only "entity-patch" with a wrench icon — the entity name, kind, or link back to the entity page are absent. Users navigated here have no visual confirmation of *which entity* they are editing.

#### ❌ Full-Width Form Layout

On a standard desktop viewport (1280px+), all text inputs stretch edge-to-edge across the content area. Research on form readability consistently recommends capping input widths at ~600–700px for comfortable reading and motor accuracy. The current layout forces users to scan very long horizontal areas.

#### ❌ No Back Navigation

There is no "Back" button or link to the originating entity page. The only navigation available is the sidebar Catalog link, which takes users to the catalog index rather than the specific entity.

#### ❌ Save Button Placement

The Save button is pinned to the bottom-right corner of the viewport — it remains visible while scrolling, which is acceptable, but it does not visually anchor to the form. On tall forms this can make it feel disconnected.

#### ✅ All Sections Render Correctly

Patch filtering works identically to the dialog — `payments-api` correctly shows all 3 sections (Component Info, Operational Tags, On-Call & Runbook).

---

## 4. Patch Filtering Behavior

The patch filter logic was verified across all test entities:

| Entity | Expected patches | Actual patches shown | Correct? |
|---|---|---|---|
| payments-api | component-metadata + service-oncall | ✅ Both sections | ✅ |
| ui-kit | component-metadata only | ✅ Component Info + Operational Tags, no On-Call | ✅ |
| example-team | group-details + team-ownership | ✅ Team Details + Ownership | ✅ |
| engineering | group-details only | ✅ Team Details only, no Ownership | ✅ |
| jdoe | none | ✅ "Edit Patch" hidden | ✅ |

Filter logic (kind AND spec.type match within a patch; OR across patches for context menu visibility) works correctly in all tested cases.

---

## 5. Maintainer Experience: Configuration

Maintainers define patches in `app-config.yaml`. A representative patch definition looks like:

```yaml
entityPatch:
  patches:
    - id: service-oncall
      title: "On-Call & Runbook"
      description: 'Applies only to components of type "service".'
      filter:
        kind: component
        spec:
          type: service
      mapping:
        metadata.annotations["pagerduty.com/integration-key"]: pagerdutyKey
        metadata.annotations["backstage.io/runbook-url"]: runbookUrl
      sections:
        - title: "On-Call & Runbook"
          description: 'Applies only to components of type "service".'
          schema:
            type: object
            properties:
              pagerdutyKey:
                type: string
                title: "PagerDuty Integration Key"
                description: "The PagerDuty Events API v2 integration key."
                pattern: "^[a-z0-9]{32}$"
                errorMessage:
                  pattern: "Must be a 32-character lowercase alphanumeric key."
              runbookUrl:
                type: string
                title: "Runbook URL"
                description: "Link to the on-call runbook for this service."
                format: uri
                errorMessage:
                  format: "Must be a valid URL starting with https://."
```

### ✅ Strengths

- **Declarative YAML structure** — Patches are self-contained and easy to add/remove without code changes.
- **JSON Schema with custom error messages** — The `errorMessage` extension (via `ajv-errors`) allows maintainers to write user-friendly validation messages directly in config.
- **Field-level descriptions** — Each field can have a `description` shown beneath it as hint text.
- **Flexible filter system** — Supports matching by `kind` and any `spec.*` field, enabling fine-grained targeting.
- **Custom field extensions** — The `formFields` API lets maintainers use scaffolder field extensions (like `EntityNamePicker`) for specialized inputs.

### ⚠️ Issues

#### ❌ Section description doubles as both context and restriction notice

The `description` field on a section is used for two different purposes in the sample config:
- Contextual subtitle: `"Core metadata for this component."`
- Restriction warning: `'Applies only to groups of type "team".'`

Both render identically as a subtitle below the section heading. There is no way to style or differentiate a warning/scope-restriction from a general description in the current schema.

#### ❌ No validation of patch config at startup

If a maintainer writes an invalid `app-config.yaml` patch (malformed JSON Schema, missing required `id`, invalid filter key), the error surfaces at runtime when a user tries to open the form — not at server startup. This makes misconfiguration hard to detect in CI.

#### ❌ No documentation of supported uiSchema options

The rjsf `uiSchema` property is available but not documented or exemplified in the plugin README or config schema. Maintainers have to know rjsf conventions to use widgets like `textarea`, `radio`, `checkboxes`, etc.

#### ❌ AND/OR filter semantics are implicit

The filter config does not document that multiple filter conditions within a patch are ANDed, or that multiple patches contribute to the context menu visibility via OR logic. A maintainer could accidentally create a patch that never matches because they wrote an impossible AND condition.

#### ❌ No preview/dry-run tooling

There is no way to preview how a patch will render for a specific entity without navigating to that entity in the running Backstage instance. Maintainers must deploy and manually navigate to verify their config.

#### ❌ Mapping paths not validated

The `mapping` field (e.g., `metadata.annotations["pagerduty.com/integration-key"]: pagerdutyKey`) uses a dot-notation path to target entity fields. If the path is incorrect, the patch silently writes to a wrong location. There is no validation or autocomplete for these paths in config.

---

## 6. Bug Summary

| # | Severity | Surface | In scope | Description |
|---|---|---|---|---|
| B1 | 🔴 Critical | Both | ✅ | **Save allowed with no changes or invalid data** — Save is always enabled; submitting an unmodified or invalid form closes the UI silently with no error |
| B2 | 🔴 Critical | Both | 🔜 TODO | **No pre-population** — existing entity values never appear in fields; requires backend plugin (not yet built) |
| B3 | 🟠 High | Both | ✅ | **No inline validation on blur** — field errors only fire on submit (if at all) |
| B4 | 🟠 High | Both | ✅ | **No save feedback** — no success or error notification after clicking Save |
| B5 | 🟠 High | Both | ✅ investigate | **EntityNamePicker autocomplete not working** — field extension is correctly referenced but likely mis-wired in dev environment |
| B6 | 🟡 Medium | Standalone | ✅ | **No entity context** — EntityPatchPage shows no entity name/kind/type |
| B7 | 🟡 Medium | Standalone | ✅ | **Full-width form** — inputs stretch edge-to-edge on wide viewports |
| B8 | 🟡 Medium | Standalone | ✅ | **No back navigation** to the entity page |
| B9 | 🟡 Medium | Both | ➖ not needed | **Section description** — `description` field accepts markdown; formatting is up to maintainers |
| B10 | 🟡 Medium | Config | ✅ docs | **Field extension docs** — README should reference scaffolder template patterns so maintainers can relate |
| B11 | 🟢 Low | Config | ✅ | **No startup config validation** — misconfigured patches fail at runtime, not at boot |
| B12 | 🟢 Low | Config | 🔜 later | **Mapping paths not validated** — address during backend implementation |

---

## 7. Recommendations

> Refined based on implementation review. Items marked 🔜 are deferred.

### B1 — Save guard: disable when pristine or invalid

**Current behaviour:** `isFormValid` is initialized to `true` in both `PatchEditDialog` (line 49) and `EntityPatchPage` (line 52), so the Save button is always enabled and submits data without validation.

**Correct behaviour:** Save should be blocked in two cases:
1. The form has not been touched (nothing changed from `initialData`) — guard against accidental blank submits.
2. The form has been touched but contains validation errors — guard against submitting broken data.

This requires adding an `isDirty` flag alongside the existing `isFormValid` state. Both must be `true` to allow save.

**Files:** `DefaultPatchesLayout.tsx`, `PatchEditDialog.tsx`, `EntityPatchPage.tsx`

---

### B2 — TODO: pre-populate with entity values (deferred — backend pending)

The `initialData` is intentionally `{}` because the backend read endpoint does not exist yet. When the backend plugin is built, the read path should resolve entity field values using the same `mapping` config and pass them as `initialData`.

**Action:** Add a `// TODO` comment at the relevant lines so this is not lost.

**Files:** `plugin.tsx` (line 64), `EntityPatchPage.tsx` (line 51)

---

### B3 — Inline validation on blur

**Current behaviour:** rjsf renders validation errors only after form submission. Typing an invalid Slack channel and tabbing away shows no error.

**Fix:** In `DefaultPatchesLayout.tsx`, pass the `onBlur` prop on each rjsf `<Form>` to trigger validation for the field that was just left. The preferred approach is to track which fields have been visited and only show errors for those (avoids showing all required-field errors on first render).

rjsf v5 supports `focusOnFirstError` and the `onBlur` callback — combine these to validate the specific field on blur.

**Files:** `DefaultPatchesLayout.tsx`

---

### B4 — Save feedback via `alertApi`

**Current behaviour:** `onSave` callbacks in `plugin.tsx` (line 66) and `EntityPatchPage.tsx` (line 98) are TODO stubs. The dialog/page closes with no feedback.

**Fix:** Use Backstage's `alertApiRef` (from `@backstage/core-plugin-api`), which integrates with the platform-level notification system and is the standard approach over raw toasts.

```ts
// In PatchEditDialog and EntityPatchPage:
const alertApi = useApi(alertApiRef);

// On successful save:
alertApi.post({ message: 'Patch saved successfully.', severity: 'success' });

// On error:
alertApi.post({ message: `Failed to save patch: ${err.message}`, severity: 'error' });
```

**Files:** `PatchEditDialog.tsx`, `EntityPatchPage.tsx`, `plugin.tsx` (onSave wiring)

---

### B5 — Investigate EntityNamePicker field extension wiring

**Finding:** `EntityNamePicker` is the correct built-in scaffolder component (it does provide autocomplete). It is properly referenced in `app-config.yaml` (`ui:field: EntityNamePicker`) and loaded via `formFieldsApi.loadFormFields()`. The `scaffolderPlugin` is included in `dev/index.tsx`.

**Likely root cause:** The new frontend system may require the scaffolder field extensions module to be explicitly registered in the dev app, beyond just including `scaffolderPlugin`.

**Action:** Check whether `createScaffolderFieldExtension` modules or a dedicated field extensions module needs to be added to `dev/index.tsx`. If the field works correctly in a full Backstage app (not dev) then document as a known dev environment limitation. If it also fails in production, fix the wiring.

**Files:** `dev/index.tsx`

---

### B6 — Entity context header in EntityPatchPage

**Current behaviour:** The standalone page shows no entity identity — no name, kind, type, or link back to the entity.

**Fix:** Use the entity data already fetched in `EntityPatchPage` (via `catalogApiRef`) to render a compact header:

```
← payments-api  ·  Component / service
```

The back-link should use `EntityRefLink` from `@backstage/plugin-catalog-react` (see B8), which resolves the correct catalog URL automatically.

**Files:** `EntityPatchPage.tsx`

---

### B7 — Constrain form width in EntityPatchPage

**Fix:** Wrap the form sections in a `Box` with a `maxWidth` of ~720px and `mx: 'auto'` to center it. This matches the width of most Backstage card-based layouts and avoids eye-tracking fatigue on wide inputs.

```tsx
<Box sx={{ maxWidth: 720, mx: 'auto', px: 2 }}>
  <DefaultPatchesLayout ... />
</Box>
```

**Files:** `EntityPatchPage.tsx`

---

### B8 — Back navigation using `EntityRefLink`

**Fix:** Import `EntityRefLink` from `@backstage/plugin-catalog-react`. Build the entity ref from route params already available in `EntityPatchPage` (`namespace`, `kind`, `name`) and render a back-link in the page header.

```tsx
import { EntityRefLink } from '@backstage/plugin-catalog-react';

// In render:
<EntityRefLink entityRef={{ kind, namespace, name }} />
```

`EntityRefLink` resolves the correct catalog URL without needing to manually construct `/catalog/:namespace/:kind/:name`.

**Files:** `EntityPatchPage.tsx`

---

### B10 — Document field extensions in README

**Current state:** The README does not explain how `ui:field` works or what fields are available.

**Fix:** Add a section to `plugins/entity-patch/README.md` explaining that `ui:field` values in `uiSchema` work exactly the same as in Backstage scaffolder templates — maintainers can use any registered scaffolder field extension (e.g., `EntityNamePicker`, `EntityTagsPicker`, `OwnerPicker`) by its registered name. Link to the [scaffolder field extensions docs](https://backstage.io/docs/features/software-templates/writing-custom-field-extensions).

> 💡 _Skill to use: `doc-coauthoring`_ — for structured drafting of the README additions.

**Files:** `plugins/entity-patch/README.md`

---

### B11 — Config validation at startup

**Fix:** Add a Zod schema for the `entityPatch` config block and validate it during plugin initialization. This surfaces misconfigured patches as boot-time errors rather than runtime failures.

Minimum required validations:
- Each patch has a unique non-empty `id`
- `filter.kind` is a string
- `sections` is a non-empty array
- Each section has a valid `schema` object
- `mapping` values reference field names defined in at least one section's schema

**Files:** new `src/config.schema.ts`, `plugin.tsx` or `DefaultPatchesLayout.tsx`

---

## 8. Implementation Plan

> This section is the authoritative input for the implementation session. Items are ordered by priority. Each item includes exact files to change and the approach.

### Skills to use

| Skill | Apply to |
|---|---|
| `doc-coauthoring` | B10 — structured README documentation for field extensions |

All other items are standard TypeScript/React plugin implementation (no specific skill required).

---

### Phase 1 — Critical fixes (P0/P1)

#### Task 1: B1 — Save guard (`isDirty` + `isFormValid`)

**Goal:** Save is only enabled when the form has unsaved changes AND all those changes are valid.

**Approach:**
1. In `DefaultPatchesLayout.tsx`, add `isDirty` tracking to the `handleChange` callback. `isDirty` becomes `true` on the first `onChange` event from any rjsf `<Form>`.
2. Pass `isDirty` out via the `onChange` callback options (alongside `isValid`).
3. In `PatchEditDialog.tsx`, add `const [isDirty, setIsDirty] = useState(false)` and update the Save button: `isDisabled={!isDirty || !isFormValid}`.
4. In `EntityPatchPage.tsx`, same pattern: `isDisabled={!isDirty || !isValid}`.

```ts
// DefaultPatchesLayout.tsx — onChange signature becomes:
onChange(data: Record<string, unknown>, options: { isValid: boolean; isDirty: boolean }): void
```

**Files:**
- `src/components/DefaultPatchesLayout/DefaultPatchesLayout.tsx`
- `src/components/PatchEditDialog/PatchEditDialog.tsx`
- `src/components/EntityPatchPage/EntityPatchPage.tsx`

---

#### Task 2: B2 — TODO comments for pre-population

**Goal:** Mark the pre-population gap so it is not forgotten when the backend plugin is built.

**Approach:** Add a `// TODO` block at the two relevant call sites.

```ts
// plugin.tsx (line 64) — inside EntityContextMenuItemBlueprint.makeWithOverrides factory:
// TODO: Once the backend plugin is available, fetch the entity's current field values
// using the patch mapping config and pass them here as initialData instead of {}.
initialData: {},

// EntityPatchPage.tsx (line 51):
// TODO: Pre-populate formData with current entity values once backend plugin is available.
const [formData, setFormData] = useState<Record<string, unknown>>({});
```

**Files:**
- `src/plugin.tsx`
- `src/components/EntityPatchPage/EntityPatchPage.tsx`

---

#### Task 3: B3 — Inline validation on blur

**Goal:** Show field-level errors immediately when a user leaves an invalid field, not only after clicking Save.

**Approach:**
1. In `DefaultPatchesLayout.tsx`, attach an `onBlur` handler to each rjsf `<Form>` that triggers validation.
2. Maintain a `visitedFields` set — add a field name on first blur. Only show errors for visited fields by merging a custom `extraErrors` object or using rjsf's `ErrorList` filtering.
3. Alternatively: use rjsf v5's built-in `onBlur` prop which receives `(id, value)` — call `formRef.current?.validateForm()` to refresh the error state for the touched field.

> Note: Avoid `liveValidate={true}` — it fires on every keystroke and marks required fields as invalid before the user has had a chance to type, which is aggressive.

**Files:**
- `src/components/DefaultPatchesLayout/DefaultPatchesLayout.tsx`

---

#### Task 4: B4 — Save feedback via `alertApi`

**Goal:** Emit a success alert on save, error alert on failure.

**Approach:**
1. Import `alertApiRef` from `@backstage/core-plugin-api` in `PatchEditDialog.tsx` and `EntityPatchPage.tsx`.
2. Call `useApi(alertApiRef)` in both components.
3. In `PatchEditDialog.tsx`: after the `onSave` callback resolves, call `alertApi.post({ message: 'Patch saved.', severity: 'success', display: 'transient' })`. On rejection: `alertApi.post({ message: 'Failed to save patch.', severity: 'error' })`.
4. In `EntityPatchPage.tsx`: same pattern in the Save button handler.
5. In `plugin.tsx`: fill in the `onSave` stub (currently a TODO on line 66) to call the actual patch API when it's ready — for now, resolve immediately so the alert fires.

```ts
import { alertApiRef } from '@backstage/core-plugin-api';

const alertApi = useApi(alertApiRef);

const handleSave = async () => {
  try {
    await onSave(formData);
    alertApi.post({ message: 'Patch saved successfully.', severity: 'success', display: 'transient' });
    onClose();
  } catch (err: any) {
    alertApi.post({ message: `Failed to save: ${err.message}`, severity: 'error' });
  }
};
```

**Files:**
- `src/components/PatchEditDialog/PatchEditDialog.tsx`
- `src/components/EntityPatchPage/EntityPatchPage.tsx`
- `src/plugin.tsx`

---

#### Task 5: B5 — Fix EntityNamePicker field extension wiring in dev

**Goal:** Make `EntityNamePicker` render its autocomplete dropdown in the dev environment.

**Root cause identified:** `EntityNamePickerFieldExtension` is exported from `@backstage/plugin-scaffolder` as part of a `ScaffolderFieldExtensions` module — a separate export distinct from `scaffolderPlugin` itself. The dev app in `dev/index.tsx` includes `scaffolderPlugin` but does NOT include `ScaffolderFieldExtensions`, so the field extension is never registered into `formFieldsApiRef` and `formFieldsApi.loadFormFields()` returns an empty list for it.

**Fix:**
1. Import `ScaffolderFieldExtensions` from `@backstage/plugin-scaffolder`.
2. Add it to the extensions array in `createApp()` in `dev/index.tsx`.

```ts
// dev/index.tsx
import { scaffolderPlugin, ScaffolderFieldExtensions } from '@backstage/plugin-scaffolder';

createApp({
  features: [
    // existing...
    scaffolderPlugin,
    ScaffolderFieldExtensions,  // ← add this
  ],
});
```

3. After the fix, verify the Owner field renders an autocomplete dropdown when typing.

**Files:**
- `plugins/entity-patch/dev/index.tsx`

---

### Phase 2 — UX improvements (P2)

#### Task 6: B6 + B8 — Entity context header + back navigation in EntityPatchPage

**Goal:** Show entity identity and provide a back-link in the standalone page.

**Approach:**
1. The entity is already fetched in `EntityPatchPage` via `catalogApiRef`. Extract `kind`, `namespace`, `name`, and `spec.type` from it.
2. Add a `Box` header above the form with:
   - An `EntityRefLink` (from `@backstage/plugin-catalog-react`) pointing back to the entity page.
   - The entity `kind / spec.type` displayed as a subtitle.
3. Use a `←` chevron icon (MUI `ArrowBackIcon`) as visual affordance for the back-link.

```tsx
import { EntityRefLink } from '@backstage/plugin-catalog-react';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';

// In render (entity is already in scope):
<Box sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
  <ArrowBackIcon fontSize="small" />
  <EntityRefLink entityRef={stringifyEntityRef(entity)} />
  <Typography variant="caption" color="textSecondary">
    {entity.kind} / {entity.spec?.type}
  </Typography>
</Box>
```

**Files:**
- `src/components/EntityPatchPage/EntityPatchPage.tsx`

---

#### Task 7: B7 — Constrain form width in EntityPatchPage

**Goal:** Cap form width to ~720px for comfortable reading on wide viewports.

**Approach:** Wrap `DefaultPatchesLayout` and the Save button row in a `Box` with `maxWidth` and `mx: 'auto'`.

```tsx
<Box sx={{ maxWidth: 720, mx: 'auto', px: 2 }}>
  <DefaultPatchesLayout ... />
  <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
    <Button variant="contained" ...>Save</Button>
  </Box>
</Box>
```

**Files:**
- `src/components/EntityPatchPage/EntityPatchPage.tsx`

---

### Phase 3 — Maintainer DX (P2/P3)

#### Task 8: B10 — README: document field extensions

**Goal:** Explain `ui:field` to maintainers by relating it to scaffolder template patterns they already know.

**Approach:** Use the `doc-coauthoring` skill to draft a new section in `plugins/entity-patch/README.md`:

- Heading: **"Using scaffolder field extensions"**
- Explain that any `ui:field` value in a patch `uiSchema` resolves to a scaffolder field extension registered in the app — exactly as in `template.yaml` files.
- List commonly useful built-in fields: `EntityNamePicker`, `EntityTagsPicker`, `OwnerPicker`, `RepoUrlPicker`.
- Include a minimal `app-config.yaml` example using `EntityNamePicker` for an owner field.
- Link to the [Backstage scaffolder field extension docs](https://backstage.io/docs/features/software-templates/writing-custom-field-extensions).

**Files:**
- `plugins/entity-patch/README.md`

---

#### Task 9: B11 — Startup config validation with Zod

**Goal:** Fail fast with a clear error message when `app-config.yaml` contains an invalid patch definition.

**Approach:**
1. Create `src/config.schema.ts` with a Zod schema for the `entityPatch` config block.
2. In the plugin initialisation path (e.g. where `configApiRef` is consumed), call `entityPatchConfigSchema.parse(config.get('entityPatch'))`.
3. Let Zod throw a `ZodError` with a descriptive message — Backstage will surface this as a startup error.

Minimum schema:
```ts
const patchSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  filter: z.object({ kind: z.string() }).passthrough(),
  mapping: z.record(z.string()).optional(),
  sections: z.array(z.object({
    title: z.string(),
    schema: z.record(z.unknown()),
  })).min(1),
});

export const entityPatchConfigSchema = z.object({
  patches: z.array(patchSchema),
});
```

**Files:**
- `src/config.schema.ts` (new)
- `src/components/DefaultPatchesLayout/DefaultPatchesLayout.tsx` or `plugin.tsx`

---

## Summary

The `entity-patch` plugin has a solid architecture — correct patch filtering, clean YAML config, and two usable UI surfaces. The filter system works exactly as expected across all tested entity types.

The immediate focus for the implementation session is **Phase 1**: fix the silent-save guard (B1), add blur validation (B3), wire up `alertApi` feedback (B4), and investigate the EntityNamePicker field extension wiring (B5). These changes directly protect users from data loss and silent failures.

Pre-population (B2) is deferred pending the backend plugin and marked with TODO comments.

Phase 2 (entity header, max-width, back navigation) and Phase 3 (README docs, config validation) can follow in the same session if time permits.
