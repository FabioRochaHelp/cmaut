<script setup>
// Troca da própria senha. Obrigatória no primeiro acesso e depois de uma
// senha provisória definida pela coordenação (não pode ser fechada).
import { ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { traduzirErro } from '@/utils/erros'
import JanelaModal from './JanelaModal.vue'

const props = defineProps({ aberto: Boolean, obrigatoria: Boolean })
const emit = defineEmits(['fechar'])
const auth = useAuthStore()
const ui = useUiStore()

const form = ref({ atual: '', nova: '', confirmacao: '' })
const erro = ref('')
const enviando = ref(false)
watch(
  () => props.aberto,
  (v) => {
    if (v) {
      form.value = { atual: '', nova: '', confirmacao: '' }
      erro.value = ''
    }
  }
)

async function salvar() {
  erro.value = ''
  if (form.value.nova.length < 8) {
    erro.value = 'A nova senha precisa ter ao menos 8 caracteres.'
    return
  }
  if (form.value.nova !== form.value.confirmacao) {
    erro.value = 'A confirmação não confere com a nova senha.'
    return
  }
  enviando.value = true
  try {
    await auth.trocarSenha(form.value.atual, form.value.nova)
    ui.avisar('Senha alterada.')
    emit('fechar')
  } catch (e) {
    erro.value = traduzirErro(e)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <JanelaModal :aberto="aberto" :titulo="obrigatoria ? 'Crie sua senha' : 'Alterar senha'" largura="460px" @fechar="!obrigatoria && emit('fechar')">
    <form id="form-senha" class="grade-form" style="grid-template-columns: 1fr" @submit.prevent="salvar">
      <p v-if="obrigatoria">Você entrou com uma senha provisória. Crie uma senha própria para continuar.</p>
      <label class="campo">
        <span>Senha atual</span>
        <input v-model="form.atual" type="password" autocomplete="current-password" required />
      </label>
      <label class="campo">
        <span>Nova senha</span>
        <input v-model="form.nova" type="password" autocomplete="new-password" minlength="8" required />
        <small>Ao menos 8 caracteres.</small>
      </label>
      <label class="campo">
        <span>Confirme a nova senha</span>
        <input v-model="form.confirmacao" type="password" autocomplete="new-password" required />
      </label>
      <p v-if="erro" class="aviso bloqueio" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <button v-if="obrigatoria" class="btn" type="button" @click="auth.sair()">Sair</button>
      <button v-else class="btn" type="button" @click="emit('fechar')">Cancelar</button>
      <button class="btn btn-primario" form="form-senha" :disabled="enviando">Salvar senha</button>
    </template>
  </JanelaModal>
</template>
