<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  api,
  formatCents,
  formatClientError,
  formatPct,
  getAttr,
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
  updated: [];
  deleted: [];
  openStakeModal: [];
}>();

const editName = ref("");
const editDollars = ref("0.00");
const editFronter = ref("");
const editLocation = ref("");
const editNeedsRefill = ref(false);

const newAttrKey = ref("");
const newAttrValue = ref("");

const showRefillBox = ref(false);
const refillDollars = ref("0.00");
const refillFronter = ref(props.currentUser);

const refundOnDelete = ref(true);
const confirmDelete = ref(false);
const busy = ref(false);
const errorMessage = ref("");
const statusMessage = ref("");

const activeMembers = computed(() => props.balances.filter((m) => m.active));
const editFronterInactive = computed(
  () =>
    Boolean(editFronter.value) &&
    !activeMembers.value.some((m) => m.member === editFronter.value),
);

function syncFields() {
  editName.value = props.item.name;
  editDollars.value = ((props.item.costCents ?? 0) / 100).toFixed(2);
  editFronter.value = props.item.fronter ?? "";
  editLocation.value = getAttr(props.item, "location");
  editNeedsRefill.value = getAttr(props.item, "needsRefill") === "true";

  refillDollars.value = ((props.item.costCents ?? 0) / 100).toFixed(2);
  const preferredFronter = props.item.fronter;
  const activeSet = new Set(activeMembers.value.map((m) => m.member));
  if (preferredFronter && activeSet.has(preferredFronter)) {
    refillFronter.value = preferredFronter;
  } else if (activeSet.has(props.currentUser)) {
    refillFronter.value = props.currentUser;
  } else {
    refillFronter.value = activeMembers.value[0]?.member ?? "";
  }
  showRefillBox.value = false;
  confirmDelete.value = false;
  errorMessage.value = "";
  statusMessage.value = "";
}

watch(() => props.item, syncFields, { immediate: true });

const customAttributes = computed(() =>
  props.item.attributes.filter((a) => a.key !== "location" && a.key !== "needsRefill"),
);

async function saveItemDetails() {
  errorMessage.value = "";
  statusMessage.value = "";
  const trimmedName = editName.value.trim();
  if (!trimmedName) {
    errorMessage.value = "Item name cannot be blank.";
    return;
  }
  const cents = parseDollarsToCents(editDollars.value);
  if (cents === null) {
    errorMessage.value = "Enter a valid non-negative price (e.g. 12.50).";
    return;
  }
  if (cents > 0 && !editFronter.value) {
    errorMessage.value = "Select who paid for this item when cost is above $0.00.";
    return;
  }

  busy.value = true;
  try {
    const res = await api.items.update({
      item: props.item.item,
      name: trimmedName,
      costCents: cents,
      fronter: cents === 0 ? "" : editFronter.value,
      location: editLocation.value.trim(),
      needsRefill: editNeedsRefill.value ? "true" : "false",
    });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    statusMessage.value = "Saved changes.";
    emit("updated");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    busy.value = false;
  }
}

async function addCustomAttribute() {
  errorMessage.value = "";
  const key = newAttrKey.value.trim();
  if (!key) {
    errorMessage.value = "Attribute name cannot be blank.";
    return;
  }
  busy.value = true;
  try {
    const res = await api.items["set-attribute"]({
      item: props.item.item,
      key,
      value: newAttrValue.value.trim(),
    });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    newAttrKey.value = "";
    newAttrValue.value = "";
    emit("updated");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    busy.value = false;
  }
}

async function deleteAttribute(key: string) {
  errorMessage.value = "";
  busy.value = true;
  try {
    const res = await api.items["remove-attribute"]({
      item: props.item.item,
      key,
    });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    emit("updated");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    busy.value = false;
  }
}

async function handleRefill() {
  errorMessage.value = "";
  const cents = parseDollarsToCents(refillDollars.value);
  if (cents === null) {
    errorMessage.value = "Enter a valid non-negative refill price.";
    return;
  }
  if (cents > 0 && !refillFronter.value) {
    errorMessage.value = "Select who bought the refill.";
    return;
  }
  busy.value = true;
  try {
    const res = await api.items.refill({
      sourceItem: props.item.item,
      costCents: cents,
      fronter: cents === 0 ? "" : refillFronter.value,
    });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    showRefillBox.value = false;
    statusMessage.value = "Refill registered with existing share split!";
    emit("updated");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    busy.value = false;
  }
}

async function toggleNeedsRefill() {
  errorMessage.value = "";
  statusMessage.value = "";
  const nextVal = getAttr(props.item, "needsRefill") === "true" ? "false" : "true";
  busy.value = true;
  try {
    const res = await api.items["set-attribute"]({
      item: props.item.item,
      key: "needsRefill",
      value: nextVal,
    });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    statusMessage.value = nextVal === "true" ? "Marked as needing a refill." : "Marked as stocked.";
    emit("updated");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    busy.value = false;
  }
}

async function handleDelete() {
  errorMessage.value = "";
  busy.value = true;
  try {
    const res = await api.items.delete({
      item: props.item.item,
      refund: refundOnDelete.value,
    });
    if ("error" in res) {
      errorMessage.value = formatClientError(res);
      return;
    }
    emit("deleted");
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <aside class="detail-panel">
    <div class="detail-top">
      <div>
        <h3>{{ item.name }}</h3>
        <p class="muted">
          Cost: <strong class="num">{{ formatCents(item.costCents ?? 0) }}</strong> · Paid by:
          <strong>{{ item.fronter ?? "No cost / unassigned" }}</strong>
        </p>
      </div>
      <div class="top-badges">
        <span v-if="getAttr(item, 'needsRefill') === 'true'" class="badge-refill">
          Needs Refill
        </span>
        <button type="button" class="btn-chip" :disabled="busy" @click="toggleNeedsRefill">
          {{ getAttr(item, "needsRefill") === "true" ? "Mark Stocked" : "Flag Needs Refill" }}
        </button>
      </div>
    </div>

    <div class="shares-box">
      <div class="section-header">
        <strong>Cost Shares</strong>
        <button
          type="button"
          class="btn-secondary"
          :disabled="(item.costCents ?? 0) === 0"
          @click="emit('openStakeModal')"
        >
          Adjust / Claim Share
        </button>
      </div>
      <p v-if="(item.costCents ?? 0) === 0" class="muted">
        Zero-cost communal item (set a price below to split costs).
      </p>
      <ul class="shares-list">
        <li v-for="s in item.shares" :key="s.member">
          <span>
            {{ s.member }}
            <small v-if="s.manual" class="lock-tag">locked</small>
          </span>
          <span>{{ formatPct(s.percentage) }} ({{ formatCents(s.shareCents) }})</span>
        </li>
      </ul>
    </div>

    <form class="edit-form" @submit.prevent="saveItemDetails">
      <strong>Edit Item &amp; Location</strong>
      <div class="grid-2">
        <label class="field">
          <span>Name</span>
          <input v-model="editName" type="text" required />
        </label>
        <label class="field">
          <span>Price ($)</span>
          <input v-model="editDollars" type="text" required />
        </label>
        <label class="field">
          <span>Paid By</span>
          <select v-model="editFronter">
            <option value="">None (only for $0.00)</option>
            <option v-if="editFronterInactive" :value="editFronter" disabled>
              {{ editFronter }} (inactive — select an active member)
            </option>
            <option v-for="b in activeMembers" :key="b.member" :value="b.member">
              {{ b.member }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>Location in House</span>
          <input v-model="editLocation" type="text" placeholder="e.g. Kitchen cabinet" />
        </label>
      </div>
      <label class="checkbox-row">
        <input v-model="editNeedsRefill" type="checkbox" />
        <span>Mark as needing a refill</span>
      </label>
      <button type="submit" class="btn-primary" :disabled="busy">Save Item Changes</button>
    </form>

    <div class="attrs-box">
      <strong>Additional Details</strong>
      <ul v-if="customAttributes.length > 0" class="attr-list">
        <li v-for="a in customAttributes" :key="a.key">
          <span><strong>{{ a.key }}:</strong> {{ a.value }}</span>
          <button type="button" class="btn-link" :disabled="busy" @click="deleteAttribute(a.key)">
            Remove
          </button>
        </li>
      </ul>
      <p v-else class="muted">No custom notes or attributes yet.</p>

      <form class="row-inline" @submit.prevent="addCustomAttribute">
        <input v-model="newAttrKey" type="text" placeholder="Attribute (e.g. precise location)" />
        <input v-model="newAttrValue" type="text" placeholder="Value" />
        <button type="submit" class="btn-chip" :disabled="busy">Set</button>
      </form>
    </div>

    <div class="actions-box">
      <div class="row-between">
        <button type="button" class="btn-secondary" @click="showRefillBox = !showRefillBox">
          {{ showRefillBox ? "Cancel Refill" : "Register Refill (Reuse Split)" }}
        </button>

        <div class="delete-group">
          <label class="checkbox-inline">
            <input v-model="refundOnDelete" type="checkbox" />
            <span>Refund balances</span>
          </label>
          <template v-if="!confirmDelete">
            <button
              type="button"
              class="btn-danger-outline"
              :disabled="busy"
              @click="confirmDelete = true"
            >
              Delete Item
            </button>
          </template>
          <template v-else>
            <button type="button" class="btn-danger" :disabled="busy" @click="handleDelete">
              Confirm Delete
            </button>
            <button type="button" class="btn-chip" :disabled="busy" @click="confirmDelete = false">
              Cancel
            </button>
          </template>
        </div>
      </div>

      <form v-if="showRefillBox" class="refill-box" @submit.prevent="handleRefill">
        <p class="muted">
          Creates a new item entry carrying forward this item's location, attributes, and share percentages.
        </p>
        <div class="grid-2">
          <label class="field">
            <span>New Price ($)</span>
            <input v-model="refillDollars" type="text" required />
          </label>
          <label class="field">
            <span>Bought By</span>
            <select v-model="refillFronter">
              <option value="">None (for $0.00)</option>
              <option v-for="b in activeMembers" :key="b.member" :value="b.member">
                {{ b.member }}
              </option>
            </select>
          </label>
        </div>
        <button type="submit" class="btn-primary" :disabled="busy">Confirm Refill</button>
      </form>
    </div>

    <p v-if="statusMessage" class="alert-ok">{{ statusMessage }}</p>
    <p v-if="errorMessage" class="alert-error" role="alert">{{ errorMessage }}</p>
  </aside>
</template>

<style scoped>
.detail-panel {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 1.25rem;
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}
.detail-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.top-badges {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.num {
  font-variant-numeric: tabular-nums;
}
.detail-top h3 {
  margin: 0;
  font-size: 1.2rem;
}
.muted {
  color: var(--ink-secondary);
  font-size: 0.87rem;
  margin: 0.25rem 0 0;
}
.badge-refill {
  background: var(--warn-bg);
  color: var(--warn);
  border: 1px solid var(--warn-border);
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.22rem 0.55rem;
  border-radius: 999px;
}
.shares-box,
.attrs-box,
.actions-box {
  border-top: 1px solid var(--border-subtle);
  padding-top: 0.9rem;
}
.section-header,
.row-between {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.shares-list,
.attr-list {
  list-style: none;
  padding: 0;
  margin: 0.55rem 0 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
}
.shares-list li,
.attr-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  padding: 0.4rem 0.65rem;
  border-radius: var(--radius-sm);
  font-variant-numeric: tabular-nums;
}
.lock-tag {
  background: var(--warn-bg);
  color: var(--warn);
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  margin-left: 0.35rem;
  font-size: 0.75rem;
}
.edit-form {
  border-top: 1px solid var(--border-subtle);
  padding-top: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}
@media (max-width: 540px) {
  .grid-2 {
    grid-template-columns: 1fr;
  }
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.85rem;
  font-weight: 600;
}
.field input,
.field select,
.row-inline input {
  padding: 0.42rem 0.6rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  font-size: 0.9rem;
}
.row-inline {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.6rem;
}
.row-inline input {
  flex: 1;
  min-width: 0;
}
.checkbox-row,
.checkbox-inline {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.87rem;
}
.delete-group {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}
.refill-box {
  margin-top: 0.85rem;
  padding: 0.85rem;
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.btn-primary {
  align-self: flex-start;
  padding: 0.5rem 0.95rem;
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
  padding: 0.42rem 0.8rem;
  background: var(--bg-surface);
  color: var(--accent);
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.btn-secondary:disabled,
.btn-primary:disabled,
.btn-danger:disabled,
.btn-danger-outline:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.btn-danger {
  padding: 0.42rem 0.8rem;
  background: var(--neg);
  color: #fff;
  border: none;
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.btn-danger-outline {
  padding: 0.42rem 0.8rem;
  background: var(--bg-surface);
  color: var(--neg);
  border: 1px solid var(--neg-border);
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.btn-chip {
  padding: 0.42rem 0.8rem;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
  border-radius: var(--radius-sm);
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
}
.btn-link {
  background: none;
  border: none;
  color: var(--neg);
  cursor: pointer;
  font-size: 0.82rem;
}
.alert-ok {
  margin: 0;
  font-size: 0.88rem;
  color: var(--pos);
  background: var(--pos-bg);
  border: 1px solid var(--pos-border);
  border-radius: var(--radius-sm);
  padding: 0.5rem 0.75rem;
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
</style>
