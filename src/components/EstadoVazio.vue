<script setup>
defineProps({ titulo: String, texto: String })
</script>

<template>
  <div class="vazio">
    <strong>{{ titulo }}</strong>
    <span v-if="texto">{{ texto }}</span>
    <div v-if="$slots.default"><slot /></div>
  </div>
</template>
