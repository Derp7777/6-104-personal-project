<script setup lang="ts">
import { onMounted, ref } from "vue";

type HealthState = "checking" | "ok" | "unavailable";

const health = ref<HealthState>("checking");
const errorMessage = ref<string>("");

async function checkHealth() {
  health.value = "checking";
  errorMessage.value = "";
  try {
    const response = await fetch("/health");
    if (response.ok) {
      health.value = "ok";
      return;
    }
    health.value = "unavailable";
    errorMessage.value = `Backend returned HTTP ${response.status}`;
  } catch (error) {
    health.value = "unavailable";
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

onMounted(() => {
  void checkHealth();
});
</script>

<template>
  <main class="container">
    <h1>Communal Item Tracker</h1>
    <p class="subtitle">MIT 6.1040 Personal Project Starter (Bun + sync-engine + Vue + MongoDB)</p>

    <section class="status-card" aria-live="polite">
      <h2>System Health</h2>
      <p>
        Backend &amp; Database:
        <strong v-if="health === 'checking'">Checking...</strong>
        <strong v-else-if="health === 'ok'" class="ok">Connected (ok)</strong>
        <strong v-else class="unavailable">Unavailable</strong>
      </p>
      <p v-if="errorMessage" class="detail">{{ errorMessage }}</p>
      <button type="button" @click="checkHealth">Re-check</button>
    </section>
  </main>
</template>

<style scoped>
.container {
  max-width: 42rem;
  margin: 3rem auto;
  padding: 0 1.25rem;
  font-family: system-ui, -apple-system, sans-serif;
  line-height: 1.5;
}

.subtitle {
  color: #555;
  margin-top: 0.25rem;
}

.status-card {
  margin-top: 1.5rem;
  padding: 1rem 1.25rem;
  border: 1px solid #ddd;
  border-radius: 8px;
}

.ok {
  color: #157347;
}

.unavailable {
  color: #b02a37;
}

.detail {
  color: #666;
  font-size: 0.9rem;
}

button {
  margin-top: 0.5rem;
  padding: 0.4rem 0.8rem;
  cursor: pointer;
}
</style>
