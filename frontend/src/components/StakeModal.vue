<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  api,
  formatCents,
  formatClientError,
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
const mode = ref<Mode>("individual");
const selectedMember = ref(props.currentUser);
const percentage = ref(0);
const manual = ref(true);
const submitting = ref(false);
const errorMessage = ref("");
const suggestOverride = ref(false);

interface OverrideRow {
  member: string;
  percentage: number;
  manual: boolean;
}
const overrideRows = ref<OverrideRow[]>([]);

function initFromItem() {
  const existing = props.item.shares.find((s) => s.member === selectedMember.value);
  percentage.value = existing ? Number(existing.percentage.toFixed(2)) : 0;
  manual.value = existing ? existing.manual : true;
  overrideRows.value = props.balances.map((b) => {
    const share = props.item.shares.find((s) => s.member === b.member);
    return {
      member: b.member,
      percentage: share ? Number(share.percentage.toFixed(2)) : 0,
      manual: share ? share.manual : true,
    };
  });
}

watch(() => props.item, initFromItem, { immediate: true });
watch(selectedMember, () => {
  const existing = props.item.shares.find((s) => s.member === selectedMember.value);
  percentage.value = existing ? Number(existing.percentage.toFixed(2)) : 0;
  manual.value = true;
  errorMessage.value = "";
  suggestOverride.value = false;
});

const individualPreview = computed(() => {
  const targetPct = Math.min(100, Math.max(0, Number(percentage.value) || 0));
  const oldPct =
    props.item.shares.find((s) => s.member === selectedMember.value)?.percentage ?? 0;
  const diff = targetPct - oldPct;
  const otherFlexible = props.item.shares.filter(
    (s) => s.member !== selectedMember.value && !s.manual,
  );
  if (Math.abs(diff) > 1e-6 && otherFlexible.length === 0) {
    return { valid: false, reason: "No unlocked flexible shares remain to absorb changes.", rows: [] };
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

  const rows = props.item.shares.map((s) => {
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
  if (!rows.some((r) => r.member === selectedMember.value)) {
    rows.push({ member: selectedMember.value, percentage: targetPct, manual: manual.value });
  }
  return { valid: true, reason: "", rows };
});

const overrideTotal = computed(() =>
  overrideRows.value.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0),
);

const overrideValid = computed(
  () =>
    overrideRows.value.length > 0 &&
    overrideRows.value.every((r) => r.percentage >= 0 && r.percentage <= 100) &&
    Math.abs(overrideTotal.value - 100) <= 0.05,
);

async function submitIndividual() {
  errorMessage.value = "";
  suggestOverride.value = false;
  submitting.value = true;
  try {
    const res = await api.stakes.adjust({
      item: props.item.item,
      member: selectedMember.value,
      percentage: Number(percentage.value),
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
    errorMessage.value = "Override percentages must each be 0–100 and sum to 100%.";
    return;
  }
  submitting.value = true;
  try {
    const res = await api.stakes.override({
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

function setPreset(pct: number) {
  percentage.value = pct;
  manual.value = true;
}

function splitEquallyOverride() {
  const n = overrideRows.value.length;
  if (n === 0) return;
  const pct = Number((100 / n).toFixed(4));
  overrideRows.value = overrideRows.value.map((r) => ({
    ...r,
    percentage: pct,
    manual: false,
  }));
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-card" role="dialog" aria-modal="true">
      <header class="modal-header">
        <div>
          <h3>Adjust Cost Split: {{ item.name }}</h3>
          <p class="muted">
            Total Cost: {{ formatCents(item.costCents ?? 0) }} · Paid by:
            {{ item.fronter ?? "None" }}
          </p>
        </div>
        <button type="button" class="btn-ghost" @click="emit('close')">Close</button>
      </header>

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

      <div v-if="mode === 'individual'" class="tab-body">
        <label class="field">
          <span>Housemate</span>
          <select v-model="selectedMember">
            <option v-for="b in balances" :key="b.member" :value="b.member">
              {{ b.member }}{{ b.member === currentUser ? " (you)" : "" }}
            </option>
          </select>
        </label>

        <label class="field">
          <span>Share Percentage: {{ Number(percentage).toFixed(1) }}%</span>
          <input v-model.number="percentage" type="range" min="0" max="100" step="0.5" />
          <div class="row-inline">
            <input v-model.number="percentage" type="number" min="0" max="100" step="0.5" />
            <button type="button" class="btn-chip" @click="setPreset(0)">Disown (0%)</button>
            <button type="button" class="btn-chip" @click="setPreset(50)">50%</button>
            <button type="button" class="btn-chip" @click="setPreset(100)">Claim 100%</button>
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
              <span>{{ row.percentage.toFixed(1) }}%</span>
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
          <span class="muted">Specify exact percentages summing to 100%.</span>
          <button type="button" class="btn-chip" @click="splitEquallyOverride">
            Reset Equal &amp; Flexible
          </button>
        </div>

        <div class="override-list">
          <div v-for="row in overrideRows" :key="row.member" class="override-row">
            <span class="member-name">{{ row.member }}</span>
            <input
              v-model.number="row.percentage"
              type="number"
              min="0"
              max="100"
              step="0.5"
              class="pct-input"
            />
            <span>%</span>
            <label class="checkbox-inline">
              <input v-model="row.manual" type="checkbox" />
              <span>Locked</span>
            </label>
          </div>
        </div>

        <p :class="['total-line', { invalid: !overrideValid }]">
          Total: {{ overrideTotal.toFixed(2) }}% (must equal 100%)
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
  max-width: 32rem;
  background: #fff;
  border-radius: 12px;
  padding: 1.5rem;
  box-shadow: 0 20px 45px rgba(15, 23, 42, 0.22);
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
  color: #52606d;
  font-size: 0.88rem;
  margin: 0.25rem 0 0;
}
.tabs {
  display: flex;
  gap: 0.5rem;
  margin: 1rem 0;
  border-bottom: 1px solid #e4e7eb;
  padding-bottom: 0.5rem;
}
.tab {
  padding: 0.45rem 0.9rem;
  border-radius: 6px;
  border: 1px solid transparent;
  background: #f5f7fa;
  cursor: pointer;
  font-weight: 600;
}
.tab.active {
  background: #e8efff;
  color: #1f5eff;
  border-color: #b2c8ff;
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
.field select,
.field input[type="number"],
.pct-input {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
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
  gap: 0.6rem;
}
.member-name {
  min-width: 7rem;
  font-weight: 600;
}
.pct-input {
  width: 5.5rem;
}
.total-line {
  font-weight: 600;
  font-size: 0.9rem;
  margin: 0;
  color: #157347;
}
.total-line.invalid,
.warn-text {
  color: #b42318;
}
.alert-error {
  margin: 0;
  font-size: 0.88rem;
  color: #b42318;
  background: #fef3f2;
  border: 1px solid #fecdca;
  border-radius: 6px;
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
  background: #1f5eff;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
}
.btn-secondary {
  padding: 0.55rem 1rem;
  background: #fff;
  color: #1f5eff;
  border: 1px solid #1f5eff;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
}
.btn-chip {
  padding: 0.3rem 0.6rem;
  border: 1px solid #cbd2d9;
  background: #fff;
  border-radius: 6px;
  font-size: 0.82rem;
  cursor: pointer;
}
.btn-ghost {
  background: transparent;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
  padding: 0.3rem 0.65rem;
  cursor: pointer;
}
.btn-primary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
