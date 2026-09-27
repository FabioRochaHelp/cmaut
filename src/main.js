import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import './styles/main.css'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import { useUiStore } from './stores/ui'
import { aoFalharSincronizacao } from './banco'
import { traduzirErro } from './utils/erros'

const app = createApp(App)
app.use(createPinia())

const auth = useAuthStore()

// Sessão expirada ou encerrada em outro aparelho: volta ao login
window.addEventListener('cmaut:sessao-encerrada', () => {
  if (auth.usuario) auth.encerrarLocal()
})
// Registro feito sem conexão e recusado pelo servidor ao sincronizar
aoFalharSincronizacao((e) => useUiStore().avisar(`Registro recusado ao sincronizar: ${traduzirErro(e)}`, 'erro', 0))

// Aguarda a sessão ser restaurada antes de montar as rotas
auth
  .iniciar()
  .then(() => {
    app.use(router)
    app.mount('#app')
  })
