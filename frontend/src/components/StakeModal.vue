<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  allocateCentsPreview,
  api,
  formatCents,
  formatClientError,
  formatPct,
  parseDollarsToCents,
  type HouseholdItem,
  type MemberBalance,
} from "../api.ts";

const props = defineProps<{
  item: HouseholdItem;
  balances: MemberBalance[];
  currentUser: string;
}>();

const emit = defineEmits<{
  close: [];
  updated: [];
}>();

type Mode = "individual" | "override";
type UnitMode = "cents" | "percent";

const mode = ref<Mode>("individual");
const unitMode = ref<UnitMode>("cents");
const selectedMember = ref(props.currentUser);

// Individual claim state (keeps full-precision exact values when untouched)
const centsInput = ref(0);
const dollarsInput = ref("0.00");
const percentageInput = ref(0);
const pctDirty = ref(false);
const manual = ref(true);

const submitting = ref(false);
const errorMessage = ref("");
const suggestOverride = ref(false);

interface OverrideRow {
  member: string;
  cents: number;
  dollarsText: string;
  percentage: number;
  pctDirty: boolean;
  manual: boolean;
}
const overrideRows = ref<OverrideRow[]>([]);

const costCents = computed(() => props.item.costCents ?? 0);

function syncSelectedMemberFields() {
  const existing = props.item.shares.find((s) => s.member === selectedMember.value);
  const c = existing ? existing.shareCents : 0;
  centsInput.value = c;
  dollarsInput.value = (c / 100).toFixed(2);
  percentageInput.value = existing ? existing.percentage : 0;
  pctDirty.value = false;
  manual.value = true;
  errorMessage.value = "";
  suggestOverride.value = false;
}

function initFromItem() {
  syncSelectedMemberFields();
  overrideRows.value = props.balances.map((b) => {
    const share = props.item.shares.find((s) => s.member === b.member);
    const c = share ? share.shareCents : 0;
    return {
      member: b.member,
      cents: c,
      dollarsText: (c / 100).toFixed(2),
      percentage: share ? share.percentage : 0,
      pctDirty: false,
      manual: share ? share.manual : true,
    };
  });
}

watch(() => props.item, initFromItem, { immediate: true });
watch(selectedMember, syncSelectedMemberFields);

function onDollarsTyped(raw: string) {
  dollarsInput.value = raw;
  const parsed = parseDollarsToCents(raw);
  if (parsed !== null) {
    centsInput.value = Math.min(costCents.value, Math.max(0, parsed));
    if (costCents.value > 0) {
      percentageInput.value = (centsInput.value / costCents.value) * 100;
      pctDirty.value = true;
    }
  }
}

function onCentsSlider(val: number) {
  centsInput.value = val;
  dollarsInput.value = (val / 100).toFixed(2);
  if (costCents.value > 0) {
    percentageInput.value = (val / costCents.value) * 100;
    pctDirty.value = true;
  }
}

function onPctChanged(val: number) {
  percentageInput.value = val;
  pctDirty.value = true;
  if (costCents.value > 0) {
    centsInput.value = Math.round((costCents.value * val) / 100);
    dollarsInput.value = (centsInput.value / 100).toFixed(2);
  }
}

function setPresetCents(c: number) {
  onCentsSlider(c);
  manual.value = true;
}

function setPresetPct(pct: number) {
  onPctChanged(pct);
  manual.value = true;
}

const individualDollarsValid = computed(() => {
  const parsed = parseDollarsToCents(dollarsInput.value);
  return parsed !== null && parsed >= 0 && parsed <= costCents.value;
});

const effectiveTargetPct = computed(() => {
  if (unitMode.value === "cents") {
    const parsed = parseDollarsToCents(dollarsInput.value);
    const c = parsed !== null ? parsed : centsInput.value;
    return costCents.value > 0 ? (c / costCents.value) * 100 : 0;
  }
  return Math.min(100, Math.max(0, Number(percentageInput.value) || 0));
});

const individualPreview = computed(() => {
  if (unitMode.value === "cents" && !individualDollarsValid.value) {
    return {
      valid: false,
      reason: `Enter a dollar amount between $0.00 and ${formatCents(costCents.value)}.`,
      rows: [],
    };
  }
  const targetPct = effectiveTargetPct.value;
  const oldPct =
    props.item.shares.find((s) => s.member === selectedMember.value)?.percentage ?? 0;
  const diff = targetPct - oldPct;
  const otherFlexible = props.item.shares.filter(
    (s) => s.member !== selectedMember.value && !s.manual,
  );
  if (Math.abs(diff) > 1e-6 && otherFlexible.length === 0) {
    return {
      valid: false,
      reason: "No unlocked flexible shares remain to absorb changes.",
      rows: [],
    };
  }
  const deltaEach = otherFlexible.length > 0 ? -diff / otherFlexible.length : 0;
  for (const s of otherFlexible) {
    if (s.percentage + deltaEach < -1e-4 || s.percentage + deltaEach > 100 + 1e-4) {
      return {
        valid: false,
        reason: "Change exceeds remaining flexible share capacity; use Full Override instead.",
        rows: [],
      };
    }
  }

  const nextPcts = props.item.shares.map((s) => {
    if (s.member === selectedMember.value) {
      return { member: s.member, percentage: targetPct, manual: manual.value };
    }
    if (s.manual) {
      return { member: s.member, percentage: s.percentage, manual: true };
    }
    return {
      member: s.member,
      percentage: Math.max(0, Math.min(100, s.percentage + deltaEach)),
      manual: false,
    };
  });
  if (!nextPcts.some((r) => r.member === selectedMember.value)) {
    nextPcts.push({ member: selectedMember.value, percentage: targetPct, manual: manual.value });
  }
  const alloc = allocateCentsPreview(costCents.value, nextPcts);
  return {
    valid: true,
    reason: "",
    rows: nextPcts.map((r) => ({
      ...r,
      cents: alloc.get(r.member) ?? 0,
    })),
  };
});

function onOverrideDollarsTyped(row: OverrideRow, raw: string) {
  row.dollarsText = raw;
  const parsed = parseDollarsToCents(raw);
  if (parsed !== null) {
    row.cents = parsed;
    if (costCents.value > 0) {
      row.percentage = (parsed / costCents.value) * 100;
      row.pctDirty = true;
    }
  }
}

function onOverridePctTyped(row: OverrideRow, val: number) {
  row.percentage = val;
  row.pctDirty = true;
  if (costCents.value > 0) {
    row.cents = Math.round((costCents.value * val) / 100);
    row.dollarsText = (row.cents / 100).toFixed(2);
  }
}

const overrideCentsTotal = computed(() =>
  overrideRows.value.reduce((sum, r) => sum + (parseDollarsToCents(r.dollarsText) ?? -1_000_000), 0),
);

const overrideCentsValid = computed(
  () =>
    overrideRows.value.length > 0 &&
    overrideRows.value.every((r) => {
      const c = parseDollarsToCents(r.dollarsText);
      return c !== null && c >= 0;
    }) &&
    overrideCentsTotal.value === costCents.value,
);

const overridePctTotal = computed(() =>
  overrideRows.value.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0),
);

const overridePctValid = computed(
  () =>
    overrideRows.value.length > 0 &&
    overrideRows.value.every((r) => r.percentage >= 0 && r.percentage <= 100) &&
    Math.abs(overridePctTotal.value - 100) <= 0.05,
);

const overrideValid = computed(() =>
  unitMode.value === "cents" ? overrideCentsValid.value : overridePctValid.value,
);

async function submitIndividual() {
  errorMessage.value = "";
  suggestOverride.value = false;
  submitting.value = true;
  try {
    const res =
      unitMode.value === "cents"
        ? await api.stakes["adjust-cents"]({
            item: props.item.item,
            member: selectedMember.value,
            cents: parseDollarsToCents(dollarsInput.value) ?? centsInput.value,
            manual: manual.value,
          })
        : await api.stakes.adjust({
            item: props.item.item,
            member: selectedMember.value,
            percentage: Number(percentageInput.value),
            manual: manual.value,
          });
    if ("error" in res) {
      if (res.error === "CONFLICT") {
        suggestOverride.value = true;
        errorMessage.value =
          "Not enough flexible shares remain to adjust automatically. Switch to Full Override to redistribute manually.";
      } else {
        errorMessage.value = formatClientError(res);
      }
      return;
    }
    emit("updated");
    emit("close");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    submitting.value = false;
  }
}

async function submitOverride() {
  errorMessage.value = "";
  if (!overrideValid.value) {
    errorMessage.value =
      unitMode.value === "cents"
        ? `Amounts must be non-negative and sum to ${formatCents(costCents.value)}.`
        : "Override percentages must each be 0–100 and sum to 100%.";
    return;
  }
  submitting.value = true;
  try {
    const res =
      unitMode.value === "cents"
        ? await api.stakes["override-cents"]({
            item: props.item.item,
            shares: overrideRows.value.map((r) => ({
              member: r.member,
              cents: parseDollarsToCents(r.dollarsText) ?? r.cents,
              manual: r.manual,
            })),
          })
        : await api.stakes.override({
            item: props.item.item,
            shares: overrideRows.value.map((r) => ({
              member: r.member,
              percentage: Number(r.percentage),
              manual: r.manual,
            })),
          });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    emit("updated");
    emit("close");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    submitting.value = false;
  }
}

function splitEquallyOverride() {
  const n = overrideRows.value.length;
  if (n === 0) return;
  const pct = 100 / n;
  const alloc = allocateCentsPreview(
    costCents.value,
    overrideRows.value.map((r) => ({ member: r.member, percentage: pct })),
  );
  overrideRows.value = overrideRows.value.map((r) => {
    const c = alloc.get(r.member) ?? 0;
    return {
      ...r,
      cents: c,
      dollarsText: (c / 100).toFixed(2),
      percentage: pct,
      pctDirty: false,
      manual: false,
    };
  });
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-card" role="dialog" aria-modal="true">
      <header class="modal-header">
        <div>
          <h3>Adjust Cost Split: {{ item.name }}</h3>
          <p class="muted">
            Total Cost: {{ formatCents(costCents) }} · Paid by: {{ item.fronter ?? "None" }}
          </p>
        </div>
        <button type="button" class="btn-ghost" @click="emit('close')">Close</button>
      </header>

      <div class="controls-bar">
        <div class="tabs">
          <button
            type="button"
            :class="['tab', { active: mode === 'individual' }]"
            @click="mode = 'individual'"
          >
            Individual Claim
          </button>
          <button
            type="button"
            :class="['tab', { active: mode === 'override' }]"
            @click="mode = 'override'"
          >
            Full Override
          </button>
        </div>

        <div class="unit-switch" role="group" aria-label="Split unit">
          <button
            type="button"
            :class="['unit-btn', { active: unitMode === 'cents' }]"
            @click="unitMode = 'cents'"
          >
            $ Cents
          </button>
          <button
            type="button"
            :class="['unit-btn', { active: unitMode === 'percent' }]"
            @click="unitMode = 'percent'"
          >
            % Percent
          </button>
        </div>
      </div>

      <div v-if="mode === 'individual'" class="tab-body">
        <label class="field">
          <span>Housemate</span>
          <select v-model="selectedMember">
            <option v-for="b in balances" :key="b.member" :value="b.member">
              {{ b.member }}{{ b.member === currentUser ? " (you)" : "" }}{{ b.active ? "" : " (inactive)" }}
            </option>
          </select>
        </label>

        <label v-if="unitMode === 'cents'" class="field">
          <span>
            Share Amount: {{ formatCents(centsInput) }}
            <small class="pct-hint">({{ formatPct(effectiveTargetPct) }})</small>
          </span>
          <input
            :value="centsInput"
            type="range"
            min="0"
            :max="costCents"
            step="1"
            @input="onCentsSlider(Number(($event.target as HTMLInputElement).value))"
          />
          <div class="row-inline">
            <div class="dollar-box">
              <span>$</span>
              <input
                :value="dollarsInput"
                type="text"
                inputmode="decimal"
                placeholder="0.00"
                @input="onDollarsTyped(($event.target as HTMLInputElement).value)"
              />
            </div>
            <button type="button" class="btn-chip" @click="setPresetCents(0)">Disown ($0.00)</button>
            <button
              type="button"
              class="btn-chip"
              @click="setPresetCents(Math.round(costCents / 2))"
            >
              ~50% ({{ formatCents(Math.round(costCents / 2)) }})
            </button>
            <button type="button" class="btn-chip" @click="setPresetCents(costCents)">
              100% ({{ formatCents(costCents) }})
            </button>
          </div>
        </label>

        <label v-else class="field">
          <span>
            Share Percentage: {{ formatPct(percentageInput) }}
            <small class="pct-hint">({{ formatCents(centsInput) }})</small>
          </span>
          <input
            :value="percentageInput"
            type="range"
            min="0"
            max="100"
            step="0.5"
            @input="onPctChanged(Number(($event.target as HTMLInputElement).value))"
          />
          <div class="row-inline">
            <input
              :value="pctDirty ? percentageInput : Number(percentageInput.toFixed(2))"
              type="number"
              min="0"
              max="100"
              step="0.5"
              @input="onPctChanged(Number(($event.target as HTMLInputElement).value))"
            />
            <button type="button" class="btn-chip" @click="setPresetPct(0)">Disown (0%)</button>
            <button type="button" class="btn-chip" @click="setPresetPct(50)">50%</button>
            <button type="button" class="btn-chip" @click="setPresetPct(100)">Claim 100%</button>
          </div>
        </label>

        <label class="checkbox-row">
          <input v-model="manual" type="checkbox" />
          <span>Lock this share (other adjustments won't shift it)</span>
        </label>

        <div class="preview-box">
          <strong>Live Distribution Preview</strong>
          <p v-if="!individualPreview.valid" class="warn-text">{{ individualPreview.reason }}</p>
          <ul v-else class="preview-list">
            <li v-for="row in individualPreview.rows" :key="row.member">
              <span>
                {{ row.member }}
                <small v-if="row.manual" class="lock-tag">locked</small>
                <small v-else class="flex-tag">flexible</small>
              </span>
              <span>{{ formatCents(row.cents) }} ({{ formatPct(row.percentage) }})</span>
            </li>
          </ul>
        </div>

        <p v-if="errorMessage" class="alert-error" role="alert">{{ errorMessage }}</p>
        <div class="modal-actions">
          <button
            v-if="suggestOverride"
            type="button"
            class="btn-secondary"
            @click="mode = 'override'"
          >
            Switch to Full Override
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="submitting || !individualPreview.valid"
            @click="submitIndividual"
          >
            {{ submitting ? "Saving..." : "Apply Share" }}
          </button>
        </div>
      </div>

      <div v-else class="tab-body">
        <div class="row-between">
          <span class="muted">
            {{
              unitMode === "cents"
                ? `Set exact dollar/cent amounts summing to ${formatCents(costCents)}.`
                : "Specify exact percentages summing to 100%."
            }}
          </span>
          <button type="button" class="btn-chip" @click="splitEquallyOverride">
            Reset Equal &amp; Flexible
          </button>
        </div>

        <div class="override-list">
          <div v-for="row in overrideRows" :key="row.member" class="override-row">
            <span class="member-name">{{ row.member }}</span>

            <template v-if="unitMode === 'cents'">
              <div class="dollar-box compact">
                <span>$</span>
                <input
                  :value="row.dollarsText"
                  type="text"
                  inputmode="decimal"
                  @input="onOverrideDollarsTyped(row, ($event.target as HTMLInputElement).value)"
                />
              </div>
              <span class="pct-hint">({{ formatPct(row.percentage) }})</span>
            </template>

            <template v-else>
              <input
                :value="row.pctDirty ? row.percentage : Number(row.percentage.toFixed(2))"
                type="number"
                min="0"
                max="100"
                step="0.5"
                class="pct-input"
                @input="onOverridePctTyped(row, Number(($event.target as HTMLInputElement).value))"
              />
              <span>%</span>
              <span class="pct-hint">({{ formatCents(row.cents) }})</span>
            </template>

            <label class="checkbox-inline">
              <input v-model="row.manual" type="checkbox" />
              <span>Locked</span>
            </label>
          </div>
        </div>

        <p v-if="unitMode === 'cents'" :class="['total-line', { invalid: !overrideCentsValid }]">
          Allocated:
          {{ overrideCentsTotal >= 0 ? formatCents(overrideCentsTotal) : "Invalid" }} /
          {{ formatCents(costCents) }}
          <span v-if="overrideCentsTotal >= 0 && overrideCentsTotal !== costCents">
            ({{ overrideCentsTotal < costCents ? "remaining" : "over by" }}
            {{ formatCents(Math.abs(costCents - overrideCentsTotal)) }})
          </span>
        </p>
        <p v-else :class="['total-line', { invalid: !overridePctValid }]">
          Total: {{ formatPct(overridePctTotal) }} (must equal 100%)
        </p>

        <p v-if="errorMessage" class="alert-error" role="alert">{{ errorMessage }}</p>

        <div class="modal-actions">
          <button
            type="button"
            class="btn-primary"
            :disabled="submitting || !overrideValid"
            @click="submitOverride"
          >
            {{ submitting ? "Saving..." : "Save Override" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 50;
}
.modal-card {
  width: 100%;
  max-width: 34rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 1.5rem;
  box-shadow: var(--shadow-lg);
}
.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}
.modal-header h3 {
  margin: 0;
}
.muted {
  color: var(--ink-secondary);
  font-size: 0.88rem;
  margin: 0.25rem 0 0;
}
.controls-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  margin: 1rem 0;
  border-bottom: 1px solid var(--border-subtle);
  padding-bottom: 0.6rem;
  flex-wrap: wrap;
}
.tabs {
  display: flex;
  gap: 0.45rem;
}
.tab {
  padding: 0.42rem 0.85rem;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: var(--bg-subtle);
  cursor: pointer;
  font-weight: 600;
}
.tab.active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: var(--accent-border);
}
.unit-switch {
  display: inline-flex;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  overflow: hidden;
}
.unit-btn {
  padding: 0.35rem 0.7rem;
  background: var(--bg-surface);
  border: none;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}
.unit-btn.active {
  background: var(--ink-primary);
  color: #fff;
}
.tab-body {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
  font-weight: 600;
}
.pct-hint {
  color: #52606d;
  font-weight: 500;
  font-size: 0.85rem;
}
.field select,
.field input[type="number"],
.pct-input {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
}
.dollar-box {
  display: inline-flex;
  align-items: center;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
  padding: 0 0.5rem;
  background: #fff;
}
.dollar-box span {
  color: #52606d;
  font-weight: 600;
  margin-right: 0.25rem;
}
.dollar-box input {
  border: none;
  outline: none;
  padding: 0.42rem 0.1rem;
  width: 5.5rem;
  font-size: 0.92rem;
}
.dollar-box.compact input {
  width: 4.5rem;
}
.row-inline {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.row-between {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}
.checkbox-row,
.checkbox-inline {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.88rem;
}
.preview-box {
  background: #f8fafc;
  border: 1px solid #e4e7eb;
  border-radius: 8px;
  padding: 0.75rem;
  font-size: 0.88rem;
}
.preview-list {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.preview-list li {
  display: flex;
  justify-content: space-between;
}
.lock-tag {
  background: #fef3c7;
  color: #92400e;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  margin-left: 0.35rem;
}
.flex-tag {
  background: #e0f2fe;
  color: #075985;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  margin-left: 0.35rem;
}
.override-list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.override-row {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
}
.member-name {
  min-width: 6.5rem;
  font-weight: 600;
}
.pct-input {
  width: 5rem;
}
.total-line {
  font-weight: 600;
  font-size: 0.9rem;
  margin: 0;
  color: var(--pos);
  font-variant-numeric: tabular-nums;
}
.total-line.invalid,
.warn-text {
  color: var(--neg);
}
.alert-error {
  margin: 0;
  font-size: 0.88rem;
  color: var(--neg);
  background: var(--neg-bg);
  border: 1px solid var(--neg-border);
  border-radius: var(--radius-sm);
  padding: 0.5rem 0.75rem;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 0.25rem;
}
.btn-primary {
  padding: 0.55rem 1rem;
  background: var(--accent);
  color: #fff;
  border: none;
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.btn-primary:hover:not(:disabled) {
  background: var(--accent-hover);
}
.btn-secondary {
  padding: 0.55rem 1rem;
  background: var(--bg-surface);
  color: var(--accent);
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.btn-chip {
  padding: 0.3rem 0.6rem;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
  border-radius: var(--radius-sm);
  font-size: 0.82rem;
  cursor: pointer;
}
.btn-ghost {
  background: transparent;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 0.3rem 0.65rem;
  cursor: pointer;
}
.btn-primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
