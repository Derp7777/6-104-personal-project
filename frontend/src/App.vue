<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  api,
  formatCents,
  formatClientError,
  formatPct,
  getAttr,
  parseDollarsToCents,
  type ActivityEntry,
  type HouseholdItem,
  type MemberBalance,
  type NotificationEntry,
} from "./api.ts";
import AuthScreen from "./components/AuthScreen.vue";
import ItemDetailPanel from "./components/ItemDetailPanel.vue";
import StakeModal from "./components/StakeModal.vue";

const loadingAuth = ref(true);
const initialized = ref(false);
const currentUser = ref<string | null>(null);

const items = ref<HouseholdItem[]>([]);
const balances = ref<MemberBalance[]>([]);
const entries = ref<ActivityEntry[]>([]);
const notifications = ref<NotificationEntry[]>([]);

const selectedItemId = ref<string | null>(null);
const searchQuery = ref("");
const onlyNeedsRefill = ref(false);

const showAddItem = ref(false);
const showAddMember = ref(false);
const showPaymentForm = ref(false);
const showStakeModal = ref(false);
const activityTab = ref<"notifications" | "all">("notifications");

const globalError = ref("");

// Add Item form state
const newItemName = ref("");
const newItemDollars = ref("0.00");
const newItemFronter = ref("");
const newItemLocation = ref("");
const newItemNeedsRefill = ref(false);
const addItemError = ref("");
const addingItem = ref(false);

// Add Housemate form state
const mateUsername = ref("");
const matePassword = ref("");
const addMateError = ref("");
const addingMate = ref(false);

// Record Payment form state
const payPayer = ref("");
const payPayee = ref("");
const payDollars = ref("0.00");
const paymentError = ref("");
const recordingPayment = ref(false);
const togglingMember = ref<string | null>(null);

const selectedItem = computed(
  () => items.value.find((i) => i.item === selectedItemId.value) ?? null,
);

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (onlyNeedsRefill.value && getAttr(item, "needsRefill") !== "true") {
      return false;
    }
    if (!q) return true;
    const loc = getAttr(item, "location").toLowerCase();
    return item.name.toLowerCase().includes(q) || loc.includes(q);
  });
});

const equalSplitPreviewPct = computed(() => {
  const activeCount = balances.value.filter((b) => b.active).length;
  return activeCount > 0 ? (100 / activeCount).toFixed(1) : "0.0";
});

async function refreshAuthStatus() {
  loadingAuth.value = true;
  try {
    const statusRes = await api.auth.status({});
    if (!("error" in statusRes)) {
      initialized.value = statusRes.initialized;
    }
    if (initialized.value) {
      const currentRes = await api.auth.current({});
      if (!("error" in currentRes)) {
        currentUser.value = currentRes.username;
        newItemFronter.value = currentRes.username;
        await loadOverview();
      } else {
        currentUser.value = null;
      }
    } else {
      currentUser.value = null;
    }
  } catch (err) {
    globalError.value = formatClientError(err);
  } finally {
    loadingAuth.value = false;
  }
}

async function loadOverview() {
  globalError.value = "";
  try {
    const res = await api.household.overview({});
    if ("error" in res) {
      if (res.error === "UNAUTHORIZED") {
        currentUser.value = null;
        return;
      }
      globalError.value = formatClientError(res);
      return;
    }
    items.value = res.overview.items;
    balances.value = res.overview.balances;
    entries.value = res.activity.entries;
    notifications.value = res.activity.notifications;

    if (selectedItemId.value && !items.value.some((i) => i.item === selectedItemId.value)) {
      selectedItemId.value = null;
    }
    if (!selectedItemId.value && items.value[0]) {
      selectedItemId.value = items.value[0].item;
    }

    if (!payPayer.value && currentUser.value) {
      payPayer.value = currentUser.value;
    }
    if (!payPayee.value) {
      const other = balances.value.find((b) => b.member !== currentUser.value);
      payPayee.value = other?.member ?? "";
    }
    const activeMembers = balances.value.filter((b) => b.active);
    if (!activeMembers.some((b) => b.member === newItemFronter.value)) {
      const preferred = activeMembers.find((b) => b.member === currentUser.value);
      newItemFronter.value = preferred?.member ?? activeMembers[0]?.member ?? "";
    }
  } catch (err) {
    globalError.value = formatClientError(err);
  }
}

async function onAuthenticated(username: string) {
  initialized.value = true;
  currentUser.value = username;
  newItemFronter.value = username;
  await loadOverview();
}

async function handleSignOut() {
  try {
    await api.auth["sign-out"]({});
  } finally {
    currentUser.value = null;
    items.value = [];
    balances.value = [];
    entries.value = [];
    notifications.value = [];
    selectedItemId.value = null;
  }
}

async function handleAddItem() {
  addItemError.value = "";
  const trimmedName = newItemName.value.trim();
  if (!trimmedName) {
    addItemError.value = "Item name must not be blank.";
    return;
  }
  const cents = parseDollarsToCents(newItemDollars.value);
  if (cents === null) {
    addItemError.value = "Enter a valid non-negative price (e.g. 9.00).";
    return;
  }
  if (cents > 0 && !newItemFronter.value) {
    addItemError.value = "Choose who paid for this item.";
    return;
  }
  addingItem.value = true;
  try {
    const res = await api.items.register({
      name: trimmedName,
      costCents: cents,
      fronter: cents === 0 ? "" : newItemFronter.value,
      location: newItemLocation.value.trim(),
      needsRefill: newItemNeedsRefill.value ? "true" : "false",
    });
    if ("error" in res) {
      addItemError.value = formatClientError(res);
      return;
    }
    newItemName.value = "";
    newItemDollars.value = "0.00";
    newItemLocation.value = "";
    newItemNeedsRefill.value = false;
    showAddItem.value = false;
    selectedItemId.value = res.item;
    await loadOverview();
  } catch (err) {
    addItemError.value = formatClientError(err);
  } finally {
    addingItem.value = false;
  }
}

async function handleAddMember() {
  addMateError.value = "";
  const u = mateUsername.value.trim();
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(u)) {
    addMateError.value = "Username must be 3–32 letters, numbers, underscores, or hyphens.";
    return;
  }
  if (matePassword.value.length < 8 || matePassword.value.length > 128) {
    addMateError.value = "Password must be 8–128 characters.";
    return;
  }
  addingMate.value = true;
  try {
    const res = await api.auth["add-member"]({
      username: u,
      password: matePassword.value,
    });
    if ("error" in res) {
      addMateError.value =
        res.error === "CONFLICT"
          ? "That username is already registered."
          : formatClientError(res);
      return;
    }
    mateUsername.value = "";
    matePassword.value = "";
    showAddMember.value = false;
    await loadOverview();
  } catch (err) {
    addMateError.value = formatClientError(err);
  } finally {
    addingMate.value = false;
  }
}

async function handleRecordPayment() {
  paymentError.value = "";
  if (!payPayer.value || !payPayee.value || payPayer.value === payPayee.value) {
    paymentError.value = "Choose two different housemates for payer and payee.";
    return;
  }
  const cents = parseDollarsToCents(payDollars.value);
  if (cents === null || cents <= 0) {
    paymentError.value = "Enter a positive payment amount (e.g. 12.00).";
    return;
  }
  recordingPayment.value = true;
  try {
    const res = await api.payments.record({
      payer: payPayer.value,
      payee: payPayee.value,
      amountCents: cents,
    });
    if ("error" in res) {
      paymentError.value = formatClientError(res);
      return;
    }
    payDollars.value = "0.00";
    showPaymentForm.value = false;
    await loadOverview();
  } catch (err) {
    paymentError.value = formatClientError(err);
  } finally {
    recordingPayment.value = false;
  }
}

async function handleToggleMemberActive(member: string, currentlyActive: boolean) {
  if (togglingMember.value !== null) return;
  globalError.value = "";
  togglingMember.value = member;
  try {
    const res = currentlyActive
      ? await api.members.deactivate({ account: member })
      : await api.members.reactivate({ account: member });
    if ("error" in res) {
      globalError.value = formatClientError(res);
      return;
    }
    await loadOverview();
  } catch (err) {
    globalError.value = formatClientError(err);
  } finally {
    togglingMember.value = null;
  }
}

function handleItemDeleted() {
  selectedItemId.value = null;
  void loadOverview();
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

onMounted(() => {
  void refreshAuthStatus();
});
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <h1>Communal Item Tracker</h1>
        <span class="tagline">Shared household inventory &amp; stake-based cost splitting</span>
      </div>

      <div v-if="currentUser" class="topbar-actions">
        <span class="user-pill">Signed in: <strong>{{ currentUser }}</strong></span>
        <button type="button" class="btn-secondary" @click="showAddMember = true">
          + Add Housemate
        </button>
        <button type="button" class="btn-ghost" @click="handleSignOut">Sign Out</button>
      </div>
    </header>

    <main class="main-wrap">
      <p v-if="loadingAuth" class="loading-state">Loading household workspace...</p>

      <AuthScreen
        v-else-if="!currentUser"
        :initialized="initialized"
        @authenticated="onAuthenticated"
        @refresh-status="refreshAuthStatus"
      />

      <template v-else>
        <p v-if="globalError" class="alert-error" role="alert">{{ globalError }}</p>

        <!-- Balances & Settlement Bar -->
        <section class="balances-card">
          <div class="section-top">
            <div>
              <h2>Household Balances</h2>
              <p class="muted">
                Positive (+) means owed money by the household; negative (-) means owes money.
              </p>
            </div>
            <button type="button" class="btn-primary" @click="showPaymentForm = !showPaymentForm">
              {{ showPaymentForm ? "Cancel Payment" : "Record Payment" }}
            </button>
          </div>

          <div class="balances-strip">
            <div v-for="b in balances" :key="b.member" :class="['balance-chip', { inactive: !b.active }]">
              <span class="balance-name">
                {{ b.member }}{{ b.member === currentUser ? " (you)" : "" }}
              </span>
              <span v-if="!b.active" class="inactive-pill">inactive</span>
              <span
                :class="[
                  'balance-amount',
                  b.netBalanceCents > 0 ? 'pos' : b.netBalanceCents < 0 ? 'neg' : 'zero',
                ]"
              >
                {{ formatCents(b.netBalanceCents, true) }}
              </span>
              <button
                v-if="b.member !== currentUser"
                type="button"
                class="btn-mini"
                :disabled="togglingMember !== null"
                @click="handleToggleMemberActive(b.member, b.active)"
              >
                {{
                  togglingMember === b.member
                    ? "Saving..."
                    : b.active
                      ? "Deactivate"
                      : "Reactivate"
                }}
              </button>
            </div>
          </div>

          <form v-if="showPaymentForm" class="payment-form" @submit.prevent="handleRecordPayment">
            <label class="inline-field">
              <span>Payer</span>
              <select v-model="payPayer">
                <option v-for="b in balances" :key="b.member" :value="b.member">
                  {{ b.member }}
                </option>
              </select>
            </label>
            <span class="arrow">pays</span>
            <label class="inline-field">
              <span>Amount ($)</span>
              <input v-model="payDollars" type="text" placeholder="10.00" required />
            </label>
            <span class="arrow">to</span>
            <label class="inline-field">
              <span>Payee</span>
              <select v-model="payPayee">
                <option v-for="b in balances" :key="b.member" :value="b.member">
                  {{ b.member }}
                </option>
              </select>
            </label>
            <button type="submit" class="btn-primary" :disabled="recordingPayment">
              {{ recordingPayment ? "Recording..." : "Submit Payment" }}
            </button>
          </form>
          <p v-if="paymentError" class="alert-error" role="alert">{{ paymentError }}</p>
        </section>

        <!-- Main Workspace: Item List + Item Detail -->
        <section class="workspace-grid">
          <div class="items-column">
            <div class="toolbar">
              <input
                v-model="searchQuery"
                type="search"
                placeholder="Search items or location..."
                class="search-input"
              />
              <label class="checkbox-inline">
                <input v-model="onlyNeedsRefill" type="checkbox" />
                <span>Needs Refill</span>
              </label>
              <button type="button" class="btn-primary" @click="showAddItem = true">
                + Add Item
              </button>
            </div>

            <div v-if="filteredItems.length === 0" class="empty-card">
              <p v-if="items.length === 0">
                No communal items registered yet. Click <strong>+ Add Item</strong> to track your
                first household item.
              </p>
              <p v-else>No items match your current filter.</p>
            </div>

            <div v-else class="items-list">
              <button
                v-for="item in filteredItems"
                :key="item.item"
                type="button"
                :class="['item-card', { selected: selectedItem?.item === item.item }]"
                @click="selectedItemId = item.item"
              >
                <div class="item-card-head">
                  <strong>{{ item.name }}</strong>
                  <span class="item-cost">{{ formatCents(item.costCents ?? 0) }}</span>
                </div>
                <div class="item-card-meta">
                  <span v-if="getAttr(item, 'location')" class="meta-pill">
                    Location: {{ getAttr(item, "location") }}
                  </span>
                  <span v-if="getAttr(item, 'needsRefill') === 'true'" class="refill-pill">
                    Needs Refill
                  </span>
                  <span v-if="item.fronter" class="meta-muted">Paid by {{ item.fronter }}</span>
                </div>
                <div class="share-pills">
                  <span v-for="s in item.shares" :key="s.member" class="share-pill">
                    {{ s.member }} {{ formatPct(s.percentage) }} ({{ formatCents(s.shareCents) }})
                  </span>
                </div>
              </button>
            </div>
          </div>

          <div>
            <ItemDetailPanel
              v-if="selectedItem"
              :item="selectedItem"
              :balances="balances"
              :current-user="currentUser"
              @updated="loadOverview"
              @deleted="handleItemDeleted"
              @open-stake-modal="showStakeModal = true"
            />
            <div v-else class="empty-card">
              Select a communal item from the list to inspect its location, shares, or refill options.
            </div>
          </div>
        </section>

        <!-- Activity & Notifications -->
        <section class="activity-card">
          <div class="section-top">
            <h2>Activity &amp; Notifications</h2>
            <div class="tabs">
              <button
                type="button"
                :class="['tab', { active: activityTab === 'notifications' }]"
                @click="activityTab = 'notifications'"
              >
                Involving You ({{ notifications.length }})
              </button>
              <button
                type="button"
                :class="['tab', { active: activityTab === 'all' }]"
                @click="activityTab = 'all'"
              >
                All Household Activity ({{ entries.length }})
              </button>
            </div>
          </div>

          <div v-if="activityTab === 'notifications'">
            <p v-if="notifications.length === 0" class="muted">
              No notifications from other housemates yet.
            </p>
            <ul v-else class="log-list">
              <li v-for="n in notifications" :key="n.entry">
                <div>
                  <strong>{{ n.actor }}</strong> — {{ n.detail }}
                  <span class="action-tag">{{ n.action }}</span>
                </div>
                <small class="muted">{{ formatTime(n.occurredAt) }}</small>
              </li>
            </ul>
          </div>

          <div v-else>
            <p v-if="entries.length === 0" class="muted">No activity recorded yet.</p>
            <ul v-else class="log-list">
              <li v-for="e in entries" :key="e.entry">
                <div>
                  <strong>{{ e.actor }}</strong> — {{ e.detail }}
                  <span v-if="e.target" class="target-tag">for {{ e.target }}</span>
                  <span class="action-tag">{{ e.action }}</span>
                </div>
                <small class="muted">{{ formatTime(e.occurredAt) }}</small>
              </li>
            </ul>
          </div>
        </section>
      </template>
    </main>

    <!-- Add Item Modal -->
    <div v-if="showAddItem" class="modal-backdrop" @click.self="showAddItem = false">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="section-top">
          <h3>Add Communal Item</h3>
          <button type="button" class="btn-ghost" @click="showAddItem = false">Close</button>
        </div>
        <form class="modal-form" @submit.prevent="handleAddItem">
          <label class="field">
            <span>Item Name</span>
            <input v-model="newItemName" type="text" placeholder="e.g. Paper Towels" required />
          </label>
          <div class="grid-2">
            <label class="field">
              <span>Cost ($)</span>
              <input v-model="newItemDollars" type="text" placeholder="9.00" required />
            </label>
            <label class="field">
              <span>Paid By</span>
              <select v-model="newItemFronter">
                <option value="">None (only for $0.00)</option>
                <option v-for="b in balances.filter((m) => m.active)" :key="b.member" :value="b.member">
                  {{ b.member }}
                </option>
              </select>
            </label>
          </div>
          <label class="field">
            <span>Location in House (optional)</span>
            <input v-model="newItemLocation" type="text" placeholder="e.g. Kitchen pantry" />
          </label>
          <label class="checkbox-inline">
            <input v-model="newItemNeedsRefill" type="checkbox" />
            <span>Already needs a refill</span>
          </label>
          <p class="muted">
            Default split: {{ equalSplitPreviewPct }}% each across all active housemates (you can
            claim more, less, or disown right after adding).
          </p>
          <p v-if="addItemError" class="alert-error" role="alert">{{ addItemError }}</p>
          <button type="submit" class="btn-primary" :disabled="addingItem">
            {{ addingItem ? "Adding..." : "Register Item" }}
          </button>
        </form>
      </div>
    </div>

    <!-- Add Housemate Modal -->
    <div v-if="showAddMember" class="modal-backdrop" @click.self="showAddMember = false">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="section-top">
          <h3>Add Household Member</h3>
          <button type="button" class="btn-ghost" @click="showAddMember = false">Close</button>
        </div>
        <p class="muted">
          Creates an account for a housemate and enrolls them in default equal item splits.
        </p>
        <form class="modal-form" @submit.prevent="handleAddMember">
          <label class="field">
            <span>Housemate Username</span>
            <input v-model="mateUsername" type="text" placeholder="e.g. bob" required />
          </label>
          <label class="field">
            <span>Temporary Password</span>
            <input v-model="matePassword" type="password" placeholder="At least 8 chars" required />
          </label>
          <p v-if="addMateError" class="alert-error" role="alert">{{ addMateError }}</p>
          <button type="submit" class="btn-primary" :disabled="addingMate">
            {{ addingMate ? "Adding..." : "Create Housemate Account" }}
          </button>
        </form>
      </div>
    </div>

    <!-- Stake Adjustment Modal -->
    <StakeModal
      v-if="showStakeModal && selectedItem && currentUser"
      :item="selectedItem"
      :balances="balances"
      :current-user="currentUser"
      @close="showStakeModal = false"
      @updated="loadOverview"
    />
  </div>
</template>

<style scoped>
:global(body) {
  margin: 0;
  background: #f3f6fa;
  color: #1f2933;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.app-shell {
  min-height: 100vh;
}
.topbar {
  background: #fff;
  border-bottom: 1px solid #d9e0e6;
  padding: 0.9rem 1.5rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}
.brand h1 {
  margin: 0;
  font-size: 1.35rem;
}
.tagline {
  color: #52606d;
  font-size: 0.85rem;
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.user-pill {
  background: #eff4ff;
  color: #1e40af;
  padding: 0.35rem 0.7rem;
  border-radius: 999px;
  font-size: 0.88rem;
}
.main-wrap {
  max-width: 72rem;
  margin: 1.5rem auto;
  padding: 0 1.25rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.balances-card,
.activity-card,
.empty-card {
  background: #fff;
  border: 1px solid #d9e0e6;
  border-radius: 12px;
  padding: 1.15rem 1.25rem;
}
.section-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.section-top h2,
.section-top h3 {
  margin: 0;
  font-size: 1.1rem;
}
.muted {
  color: #52606d;
  font-size: 0.86rem;
  margin: 0.2rem 0 0;
}
.balances-strip {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-top: 0.9rem;
}
.balance-chip {
  border: 1px solid #e4e7eb;
  background: #f8fafc;
  border-radius: 8px;
  padding: 0.55rem 0.9rem;
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.balance-chip.inactive {
  opacity: 0.72;
}
.inactive-pill {
  background: #e4e7eb;
  color: #52606d;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.1rem 0.4rem;
  border-radius: 999px;
}
.btn-mini {
  border: 1px solid #cbd2d9;
  background: #fff;
  border-radius: 5px;
  font-size: 0.75rem;
  padding: 0.15rem 0.45rem;
  cursor: pointer;
}
.balance-name {
  font-weight: 600;
}
.balance-amount {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.balance-amount.pos {
  color: #157347;
}
.balance-amount.neg {
  color: #b42318;
}
.balance-amount.zero {
  color: #52606d;
}
.payment-form {
  margin-top: 1rem;
  padding-top: 0.9rem;
  border-top: 1px solid #edf0f2;
  display: flex;
  align-items: flex-end;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.inline-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.84rem;
  font-weight: 600;
}
.inline-field select,
.inline-field input {
  padding: 0.42rem 0.6rem;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
}
.arrow {
  padding-bottom: 0.5rem;
  color: #52606d;
  font-size: 0.9rem;
}
.workspace-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 1.25rem;
  align-items: start;
}
@media (max-width: 860px) {
  .workspace-grid {
    grid-template-columns: 1fr;
  }
}
.items-column {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.toolbar {
  display: flex;
  gap: 0.6rem;
  align-items: center;
  flex-wrap: wrap;
}
.search-input {
  flex: 1;
  min-width: 11rem;
  padding: 0.48rem 0.75rem;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
  background: #fff;
}
.items-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.item-card {
  text-align: left;
  background: #fff;
  border: 1px solid #d9e0e6;
  border-radius: 10px;
  padding: 0.85rem 1rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.item-card.selected {
  border-color: #1f5eff;
  box-shadow: 0 0 0 2px rgba(31, 94, 255, 0.16);
}
.item-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 1rem;
}
.item-cost {
  font-weight: 700;
}
.item-card-meta,
.share-pills {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
  align-items: center;
}
.meta-pill {
  background: #eef2f6;
  color: #334e68;
  font-size: 0.78rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
}
.refill-pill {
  background: #fef3c7;
  color: #92400e;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
}
.meta-muted {
  color: #616e7c;
  font-size: 0.8rem;
}
.share-pill {
  background: #f8fafc;
  border: 1px solid #e4e7eb;
  font-size: 0.76rem;
  padding: 0.12rem 0.45rem;
  border-radius: 4px;
}
.tabs {
  display: flex;
  gap: 0.4rem;
}
.tab {
  padding: 0.35rem 0.75rem;
  border-radius: 6px;
  border: 1px solid #e4e7eb;
  background: #f8fafc;
  cursor: pointer;
  font-size: 0.86rem;
  font-weight: 600;
}
.tab.active {
  background: #e8efff;
  color: #1f5eff;
  border-color: #b2c8ff;
}
.log-list {
  list-style: none;
  padding: 0;
  margin: 0.85rem 0 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.log-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 0.75rem;
  background: #f8fafc;
  border-radius: 6px;
  font-size: 0.88rem;
  flex-wrap: wrap;
}
.action-tag {
  margin-left: 0.4rem;
  background: #e4e7eb;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  font-size: 0.75rem;
}
.target-tag {
  margin-left: 0.35rem;
  color: #1e40af;
  font-weight: 600;
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 40;
}
.modal-card {
  width: 100%;
  max-width: 28rem;
  background: #fff;
  border-radius: 12px;
  padding: 1.4rem;
}
.modal-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-top: 0.9rem;
}
.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.86rem;
  font-weight: 600;
}
.field input,
.field select {
  padding: 0.45rem 0.65rem;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
}
.checkbox-inline {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.88rem;
}
.btn-primary {
  padding: 0.48rem 0.9rem;
  background: #1f5eff;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
}
.btn-secondary {
  padding: 0.45rem 0.85rem;
  background: #fff;
  color: #1f5eff;
  border: 1px solid #1f5eff;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
}
.btn-ghost {
  background: transparent;
  border: 1px solid #cbd2d9;
  border-radius: 6px;
  padding: 0.35rem 0.7rem;
  cursor: pointer;
}
.alert-error {
  margin: 0.5rem 0 0;
  font-size: 0.88rem;
  color: #b42318;
  background: #fef3f2;
  border: 1px solid #fecdca;
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
}
.loading-state {
  text-align: center;
  color: #52606d;
  padding: 3rem 1rem;
}
</style>
