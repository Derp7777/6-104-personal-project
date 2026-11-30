<script setup lang="ts">
import { computed, ref } from "vue";
import { api, formatClientError } from "../api.ts";

const props = defineProps<{
  initialized: boolean;
}>();

const emit = defineEmits<{
  authenticated: [username: string];
  refreshStatus: [];
}>();

const username = ref("");
const password = ref("");
const confirmPassword = ref("");
const submitting = ref(false);
const errorMessage = ref("");

const validationError = computed(() => {
  const u = username.value.trim();
  if (u.length === 0) return "";
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(u)) {
    return "Username must be 3–32 letters, numbers, underscores, or hyphens.";
  }
  if (password.value.length > 0 && (password.value.length < 8 || password.value.length > 128)) {
    return "Password must be 8–128 characters.";
  }
  if (!props.initialized && confirmPassword.value.length > 0 && password.value !== confirmPassword.value) {
    return "Passwords do not match.";
  }
  return "";
});

async function handleSubmit() {
  errorMessage.value = "";
  const u = username.value.trim();
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(u)) {
    errorMessage.value = "Username must be 3–32 letters, numbers, underscores, or hyphens.";
    return;
  }
  if (password.value.length < 8 || password.value.length > 128) {
    errorMessage.value = "Password must be 8–128 characters.";
    return;
  }
  if (!props.initialized && password.value !== confirmPassword.value) {
    errorMessage.value = "Passwords do not match.";
    return;
  }

  submitting.value = true;
  try {
    if (!props.initialized) {
      const res = await api.auth.bootstrap({ username: u, password: password.value });
      if ("error" in res) {
        if (res.error === "CONFLICT") {
          errorMessage.value = "Household already initialized. Please sign in.";
          emit("refreshStatus");
          return;
        }
        errorMessage.value = formatClientError(res);
        return;
      }
      emit("authenticated", res.account);
    } else {
      const res = await api.auth["sign-in"]({ username: u, password: password.value });
      if ("error" in res) {
        errorMessage.value =
          res.error === "UNAUTHORIZED"
            ? "Incorrect username or password."
            : formatClientError(res);
        return;
      }
      emit("authenticated", res.account);
    }
  } catch (err) {
    errorMessage.value = formatClientError(err);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="auth-card">
    <div class="auth-header">
      <h2>{{ initialized ? "Sign In to Household" : "Create First Household Member" }}</h2>
      <p class="muted">
        {{
          initialized
            ? "Sign in with your household username and password."
            : "The database is empty. Register the first household member to get started; once created, members can invite housemates from the dashboard."
        }}
      </p>
    </div>

    <form class="auth-form" @submit.prevent="handleSubmit">
      <label class="field">
        <span>Username</span>
        <input
          v-model="username"
          type="text"
          autocomplete="username"
          placeholder="e.g. alice"
          required
        />
      </label>

      <label class="field">
        <span>Password</span>
        <input
          v-model="password"
          type="password"
          :autocomplete="initialized ? 'current-password' : 'new-password'"
          placeholder="At least 8 characters"
          required
        />
      </label>

      <label v-if="!initialized" class="field">
        <span>Confirm Password</span>
        <input
          v-model="confirmPassword"
          type="password"
          autocomplete="new-password"
          placeholder="Re-enter password"
          required
        />
      </label>

      <p v-if="validationError" class="hint-error">{{ validationError }}</p>
      <p v-if="errorMessage" class="alert-error" role="alert">{{ errorMessage }}</p>

      <button type="submit" class="btn-primary" :disabled="submitting">
        {{ submitting ? "Working..." : initialized ? "Sign In" : "Create Account & Sign In" }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.auth-card {
  max-width: 26rem;
  margin: 4rem auto;
  padding: 2rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}
.auth-header h2 {
  margin: 0 0 0.5rem;
  font-size: 1.35rem;
  letter-spacing: -0.01em;
}
.muted {
  color: var(--ink-secondary);
  font-size: 0.92rem;
  margin: 0 0 1.25rem;
}
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
  font-weight: 600;
}
.field input {
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  font-size: 0.95rem;
}
.hint-error,
.alert-error {
  margin: 0;
  font-size: 0.88rem;
  color: var(--neg);
  background: var(--neg-bg);
  border: 1px solid var(--neg-border);
  border-radius: var(--radius-sm);
  padding: 0.5rem 0.75rem;
}
.btn-primary {
  padding: 0.65rem 1rem;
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
.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
