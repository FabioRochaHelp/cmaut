# CLAUDE.md

Contexto para agentes de código trabalhando neste repositório.

## Projeto
Sistema de gestão do Curso de Mergulho Autônomo do 14º GB (CBPMESP, Presidente Prudente/SP).
Vue 3 (Composition API, `<script setup>`, JavaScript, sem TypeScript) + Vite + Pinia + Vue Router.
Hospedagem compartilhada Hostinger: API em PHP 8.1+ sem dependências (`public/api/`) com MySQL/MariaDB. No servidor não há Node/npm: o site sobe já compilado (`hostinger/cmaut-site.zip`) e o banco é criado por `hostinger/banco.sql`. A versão anterior em Firebase está em `backup/versao-firebase-2026-09-25.tar.gz`.
Interface, código, nomes de variáveis e mensagens em português do Brasil.

## Comandos
- `npm run ambiente` / `ambiente:parar` / `ambiente:zerar`: Docker de desenvolvimento (`dev/docker-compose.yml`: MySQL 8.0 em 127.0.0.1:3406, Apache+PHP 8.3 servindo `public/` em 127.0.0.1:8010 com `dev/config.php`, phpMyAdmin em 127.0.0.1:8411). O `banco.sql` é importado na primeira subida.
- `npm run ambiente:popular` (`dev/popular.mjs`): recria a turma `turma-teste` com ~3 semanas de curso (dados fictícios, progressão calculada com `calculo/`) e os usuários `instrutor|monitor|saude|comando|aluno@teste.local` (senha `teste1234`). Não mexe em outras turmas.
- `npm run dev` (Vite em 5173, proxy de `/api` para o Apache do Docker) / `npm run build`
- `npm run testar` (testes dos cálculos em `calculo/`)
- `npm run pacote` (build + `hostinger/cmaut-site.zip`; `VITE_BASE=/pasta/` para subpasta do domínio)
- Não há testes versionados da API; ao mexer em `public/api/`, valide contra o ambiente Docker chamando `api/index.php` (POST com `X-CMAUT: 1`).

## Arquitetura
- `public/api/lib/regras.php` (`permitido`): fonte da verdade das regras de negócio críticas (aptidão para mergulhar, validação só por instrutor, retificação só com versão anterior gravada, isolamento de dados clínicos). É a tradução das antigas Security Rules: toda leitura e gravação da API passa por ali (consultas devolvem só os documentos que o usuário pode ler; um lote recusado não grava nada). Qualquer regra nova de negócio deve ser garantida aqui, nunca só na interface.
- API (`public/api/index.php`, uma rota POST com `acao`): `lib/documentos.php` guarda cada registro como documento JSON na tabela `documentos` pelo caminho (mesma estrutura de coleções da época do Firestore); valores especiais `{"__ts": ms}` (data), `{"__op": "agora"|"apagar"|"unir"|"remover"}`. `lib/nucleo.php`: sessão (token em cookie httpOnly, hash na tabela `sessoes`), contas (`contas`, bcrypt, `deve_trocar_senha`), bloqueio por tentativas. `lib/arquivos.php`: anexos da saúde em `api/arquivos/` (bloqueada ao acesso direto). Toda requisição exige o cabeçalho `X-CMAUT: 1` (CSRF).
- `src/banco.js`: imita a interface do Firestore usada pelas telas (`doc`, `collection`, `query`/`where`/`orderBy`, `getDoc(s)`, `setDoc` com merge, `updateDoc` com caminho pontuado, `writeBatch`, `runTransaction`, `onSnapshot`, `serverTimestamp`, `deleteField`, `arrayUnion`/`arrayRemove`, `Timestamp`). `onSnapshot` consulta a API a cada 15 s (todas as assinaturas numa requisição `lote`) e logo após cada gravação; guarda o último resultado em cache local e, sem conexão, põe as gravações numa fila no `localStorage`. `src/api.js`: chamadas HTTP.
- Perfis: campo `role` em `usuarios/{uid}` (não custom claims); `ativo: false` bloqueia tudo. Pertencer à equipe é `usuarios/{uid}.turmas` contendo a turma (mantido junto com `turmas/{t}/equipe` pela coordenação). Só o coordenador grava em `usuarios`.
- `src/utils/usuarios.js`: criação de contas (`criarConta` na API), senha provisória (`redefinirSenha`), equipe e ativação, feitas pela coordenação no app. Não há envio de e-mail: "esqueci a senha" orienta a pedir senha provisória à coordenação, e toda senha provisória obriga a troca no acesso seguinte (`TrocaSenha.vue`).
- `calculo/progressao.js`: cálculo puro da progressão por fase, notas e frequência (testável), importado pelo app em `src/utils/progressao.js`, que recalcula `resumoProgressao` após cada lançamento (`atualizarProgressao`).
- `calculo/seguranca.js` (`avisosSeguranca`): medidas de segurança do CEP para uma sessão de mergulho (mín. 2 instrutores, 4 em UD-05/06, octopus, dupla do kit APH/O₂, hospital, câmara/transporte e 1 bote a cada 5 alunos em ambiente aberto, marés no mar, instrutor por dupla e cabo de fundo acima de 30 m). Só gera avisos: o registro é permitido e os textos ficam em `mergulhos/{id}.avisosSeguranca` (não editáveis). Testes em `calculo/teste-seguranca.js`.
- Coleções da turma além das operacionais: `docentes` (corpo docente com ou sem conta; coordenação grava), `questionarios/{alunoId}` (avaliação docente: o próprio aluno cria uma vez enquanto `turmas/{t}.questionarioAberto`; só coordenação e comando leem todas), `enxoval/{alunoId}` (conferência do material; equipe grava). No documento da turma: `cangas`, `missoes` (a missão `MISSAO_KIT_APH` preenche a dupla do kit nos mergulhos), `enxoval` (lista de itens), `seguranca` (plano padrão).
- `situacaoFinal` (`calculo/progressao.js`): aprovado/reprovado/pendente para a ata (fases, notas finais e 75% de frequência).
- `src/utils/lotes.js` (`loteDividido`): hoje só devolve `writeBatch()` (a API aplica até 500 operações de forma atômica); mantido pelo nome usado nas telas.
- `src/stores/turma.js`: estado em tempo real da turma selecionada (turma, fases com cor, alunos, equipe, aptidões, currículo). Telas leem daqui.
- `src/utils/curriculo.js` (`CEP_2011`): currículo do CEP (`docs/`), com matérias → UDs → assuntos, carga horária em h-a e docentes por assunto. É copiado para `turmas/{t}.curriculo` na criação da turma (ou pela tela Currículo); turmas sem esse campo usam o comportamento antigo (faltas por atividade, sem notas por matéria).
- `src/composables/firestore.js` (`useColecao`, nome histórico): assinatura reativa de consultas. `src/composables/gravar.js` (`useGravar`): grava respeitando o modo offline.
- `src/components/TanqueFase.vue`: indicador visual de progresso de fase (nível de água).

## Convenções
- Datas de eventos como string `AAAA-MM-DD` (campo `data`); horários `HH:MM`; carimbos com `serverTimestamp()`. Validade de aptidão é `Timestamp`.
- Critérios de fase além dos originais: `exerciciosObrigatorios` (assuntoIds que precisam de mergulho validado do aluno, em qualquer fase) e `profundidadeMinima` (maior profundidade validada). `FASES_SUGERIDAS` segue as UDs 04 a 06 de Equipamento; teoria e Ed. Física são acompanhadas pelas notas por matéria, não por fases.
- Um documento de mergulho por aluno (sessões em lote compartilham `sessaoId`). A sessão grava `instrutores: [{ id | null, nome }]` (externos sem conta têm `id: null`), `instrutorOctopus`, `assuntoId` (exercício do currículo), `noturno`/`roupaSeca`/`embarcado` e `seguranca` (plano da sessão); `instrutorId`/`instrutorNome` continuam como compatibilidade (primeiro id; nomes juntos). O plano padrão (hospital, câmara, transporte, comunicação) fica em `turmas/{t}.seguranca`.
- Notas (avaliação `tipo: 'teorica'`) são por matéria do currículo: `materiaId` + `verificacao` (`VC` | `VE` | `VF`), exigidos pelas regras. Por matéria: média = (VC + 2·VE)/3 com as médias de cada tipo; ≥ 7 dispensa da VF; senão nota final = (média + VF)/2; aprovado com ≥ 5 (`calcularNotas` em `calculo/progressao.js`). A VF é a única segunda chance: não se relança a mesma verificação. `faseId` numa nota é opcional (só para a `notaMinima` de fase, onde vale a melhor nota).
- Avaliações práticas (checklist de habilidades) continuam por fase, com tentativas: cada tentativa é um documento novo.
- Atividade (`turmas/{t}/atividades`) tem `tempos` (h-a de 45 min), `assuntoId` do currículo e `docentes` (texto). Frequência em h-a: o curso exige presença em 75% da carga total; faltas justificadas contam como ausência (`situacaoFrequencia`). Tipos `teste` e `administracao` somam nas cargas de avaliação e de administração.
- `resumoProgressao` só é gravado por `src/utils/progressao.js`, sozinho numa atualização (as regras exigem). Todo lançamento novo que afete a progressão deve chamar `atualizarProgressao`.
- Estilos globais em `src/styles/main.css` (tokens e classes utilitárias); estilos de tela em `<style scoped>`. Fontes Barlow / Barlow Condensed via @fontsource.
- Consultas: a API lê a coleção inteira do caminho e filtra/ordena em PHP (volume de uma turma é pequeno). Documentos sem o campo ordenado ficam fora do resultado, como no Firestore.

## Pendências conhecidas
- Turmas criadas antes do alinhamento ao CEP: a coordenação aplica o currículo (tela Currículo) e troca as fases pelo botão "Usar fases do CEP" (Fases e critérios); registros nas fases antigas deixam de contar.
- Módulo de equipamentos coletivos (cilindros, reguladores, manutenção); o enxoval individual já é conferido.
- Alerta agendado de aptidão vencendo (cron da Hostinger + e-mail).
- Relatórios em PDF (ficha individual e ata de conclusão) além da impressão do navegador (a ata e a relação do certificado já existem para impressão em `ConclusaoView`).
- Testes automatizados da API versionados no repositório (hoje validada manualmente contra o ambiente Docker).
- Auditoria: a coleção `auditoria` não recebe novos registros (retificações continuam com histórico em `mergulhos/{id}/versoes`).
- `scripts/criar-coordenador.mjs` e `scripts/chave-servico.json` são da época do Firebase e podem ser removidos (revogar a chave no console do Firebase).

## Identidade visual
- `public/logo.png`: insígnia de mergulhador do CB recortada da arte original (fundo transparente, contorno preto preservado). Usada no menu lateral e no login.
- `public/favicon.png`: recorte do disco central (mergulhador), legível em tamanho pequeno.
- `public/icone-192.png`, `icone-512.png`, `icone-maskable-512.png`, `apple-touch-icon.png`: ícones do PWA sobre fundo #0E2A38.
- Para trocar a arte, regenere todos os arquivos acima a partir da nova imagem.
