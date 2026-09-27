<script setup>
defineProps({ nome: { type: String, required: true }, tamanho: { type: [Number, String], default: 20 } })
const CAMINHOS = {
  painel: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  alunos: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 3.65a3.5 3.5 0 0 1 0 6.7',
  chamada: 'M9 11l2.5 2.5L16 9M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z',
  mergulho: 'M2 9c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 14c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 19c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0',
  avaliacao: 'M9 4h6v3H9zM7 5.5H5.5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1H17M8.5 13l2 2 4.5-4.5',
  ocorrencia: 'M12 3.5L2.5 20h19L12 3.5zM12 10v4.5M12 17.5v.01',
  saude: 'M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z',
  turmas: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
  config: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.4 7.4 0 0 1-2.2 1.3l-.3 2h-4l-.3-2a7.4 7.4 0 0 1-2.2-1.3l-1.9.7-2-3.4 1.6-1.2a7.5 7.5 0 0 1 0-3l-1.6-1.2 2-3.4 1.9.7a7.4 7.4 0 0 1 2.2-1.3l.3-2h4l.3 2a7.4 7.4 0 0 1 2.2 1.3l1.9-.7 2 3.4-1.6 1.2a7.5 7.5 0 0 1 0 3z',
  usuarios: 'M15 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM4.5 20a7 7 0 0 1 14 0M19 3.5v4M17 5.5h4',
  auditoria: 'M4 5h16M4 10h16M4 15h10M4 20h7M18 15v5M18 21.5v.01',
  notas: 'M4 4h16v16H4zM4 9h16M4 14h16M10 4v16',
  calendario: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  curriculo: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7h6',
  docentes: 'M12 4L2 9l10 5 10-5-10-5zM6 11v5c3 2.5 9 2.5 12 0v-5M21 9v6',
  duplas: 'M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 21v-4a4 4 0 0 1 4-4h2M21 21v-4a4 4 0 0 0-4-4h-2M9 16h6',
  enxoval: 'M8 7V5a4 4 0 0 1 8 0v2M5 7h14l-1 14H6zM9 12h6',
  diploma: 'M4 4h16v11H4zM8 8h8M8 11h5M15 15v6l2-1.5 2 1.5v-6',
  estrela: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
  evolucao: 'M3 20h18M6 16v-4M11 16V8M16 16v-6M20 16V4',
  sair: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  fechar: 'M6 6l12 12M18 6L6 18',
  mais: 'M12 5v14M5 12h14',
  cima: 'M6 15l6-6 6 6',
  baixo: 'M6 9l6 6 6-6',
  cadeado: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  imprimir: 'M7 9V3.5h10V9M7 17.5H4.5v-7h15v7H17M7 14.5h10v6H7z',
  offline: 'M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.2-2.5M19 13a10 10 0 0 0-2.3-1.6M2 9.3a15 15 0 0 1 4.5-2.8M22 9.3A15 15 0 0 0 11 5.5M12 20v.01'
}
</script>

<template>
  <svg
    :width="tamanho"
    :height="tamanho"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="CAMINHOS[nome] || ''" />
  </svg>
</template>
