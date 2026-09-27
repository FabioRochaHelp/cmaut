// Chamadas à API PHP (api/index.php). Erros saem com "code" no mesmo padrão
// usado por traduzirErro (ex.: permission-denied, auth/invalid-credential).
const URL_API = `${import.meta.env.BASE_URL}api/index.php`

export function erroApi(code, message) {
  return Object.assign(new Error(message), { code })
}

async function interpretar(resposta) {
  let corpo
  try {
    corpo = await resposta.json()
  } catch {
    throw erroApi('unavailable', 'O servidor respondeu de forma inesperada. Tente novamente.')
  }
  if (!resposta.ok || corpo.erro) {
    const e = erroApi(corpo.erro?.code || 'unavailable', corpo.erro?.message || 'Falha na comunicação com o servidor.')
    if (e.code === 'unauthenticated') window.dispatchEvent(new CustomEvent('cmaut:sessao-encerrada'))
    throw e
  }
  return corpo.resultado
}

export async function chamar(acao, dados = {}) {
  let resposta
  try {
    resposta = await fetch(URL_API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CMAUT': '1' },
      body: JSON.stringify({ acao, ...dados })
    })
  } catch {
    throw erroApi('unavailable', 'Sem conexão com o servidor.')
  }
  return interpretar(resposta)
}

// Envio de arquivo (multipart); campos extras vão junto
export async function enviarArquivo(acao, arquivo, campos = {}) {
  const form = new FormData()
  form.append('acao', acao)
  for (const [k, v] of Object.entries(campos)) form.append(k, v)
  form.append('arquivo', arquivo)
  let resposta
  try {
    resposta = await fetch(URL_API, { method: 'POST', credentials: 'same-origin', headers: { 'X-CMAUT': '1' }, body: form })
  } catch {
    throw erroApi('unavailable', 'Sem conexão com o servidor.')
  }
  return interpretar(resposta)
}

// Download de arquivo protegido: devolve um Blob
export async function baixar(acao, dados = {}) {
  let resposta
  try {
    resposta = await fetch(URL_API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CMAUT': '1' },
      body: JSON.stringify({ acao, ...dados })
    })
  } catch {
    throw erroApi('unavailable', 'Sem conexão com o servidor.')
  }
  if ((resposta.headers.get('Content-Type') || '').includes('application/json')) return interpretar(resposta)
  return resposta.blob()
}
