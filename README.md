# Curso de Mergulho Autônomo – 14º GB

Sistema web (PWA) para gerir o Curso de Mergulho Autônomo do 14º Grupamento de Bombeiros (Presidente Prudente), alinhado ao CEP de Mergulho Autônomo (222 h-a): currículo e carga horária, QTS, chamada em horas-aula, notas por matéria (VC/VE/VF), logbook de mergulhos com validação e medidas de segurança, progressão por fase, aptidão médica, corpo docente, cangas e missões, enxoval, avaliação docente e ata de conclusão.

Stack: Vue 3 + Vite + Pinia + Vue Router no navegador; API em PHP 8.1+ (sem dependências) com MySQL/MariaDB. Feito para hospedagem compartilhada (Hostinger): o site é enviado já compilado, sem Node/npm no servidor.

## Publicar na Hostinger

O pacote pronto fica em `hostinger/`:

- `cmaut-site.zip`: o site compilado com a API (conteúdo da pasta `dist/`).
- `banco.sql`: criação das tabelas e do usuário inicial da coordenação.

Passo a passo:

1. **Banco**: hPanel → Bancos de dados → MySQL → crie o banco e o usuário (anote nome do banco, usuário e senha).
2. **Tabelas**: hPanel → phpMyAdmin → selecione o banco → aba *Importar* → `banco.sql` → *Executar*.
3. **Arquivos**: hPanel → Gerenciador de arquivos → `public_html` → envie `cmaut-site.zip` e use *Extrair*. Confira que o `.htaccess` foi extraído (arquivos ocultos).
4. **Configuração**: em `public_html/api/`, copie `config.exemplo.php` para `config.php` e preencha banco, usuário e senha (o host costuma ser `localhost`).
5. **HTTPS**: ative o SSL do domínio no hPanel (o login e o PWA exigem HTTPS; o `.htaccess` redireciona para HTTPS).
6. Acesse o domínio e entre com **coordenacao@cmaut.local** / **password**. O sistema obriga a criar uma senha nova no primeiro acesso.

Para atualizar o sistema depois, gere um novo pacote e extraia por cima: o `config.php` e os anexos (`api/arquivos/`) não fazem parte do pacote e são preservados.

Requisitos do servidor: PHP 8.1 ou superior com PDO MySQL (padrão na Hostinger), Apache/LiteSpeed com `mod_rewrite`.

## Gerar o pacote

```bash
npm install
npm run pacote          # build + hostinger/cmaut-site.zip
```

Para publicar numa subpasta do domínio (ex.: `https://dominio/mergulho/`), gere com `VITE_BASE=/mergulho/ npm run pacote` e extraia o zip nessa pasta.

## Perfis

| Perfil | O que faz |
|---|---|
| Coordenação | Tudo: turmas, currículo, fases, alunos, usuários e senhas provisórias, docentes, cangas, questionário, ata |
| Instrutor | Valida mergulhos, lança avaliações, faz chamada e registra ocorrências nas turmas em que está na equipe |
| Monitor | Faz chamada, registra mergulhos (pendentes até um instrutor validar) e confere enxoval |
| Saúde | Define aptidão médica; único perfil com acesso aos dados clínicos e anexos |
| Comando | Leitura de painéis, fichas, ata, avaliação docente e auditoria |
| Aluno | Vê a própria evolução e responde a avaliação docente |

## Regras de negócio garantidas no servidor

Estão em `public/api/lib/regras.php` (toda leitura e gravação passa por ali), não apenas na interface:

- Mergulho só pode ser registrado para aluno com aptidão médica válida; entra como pendente e só instrutor da turma (ou coordenação) valida.
- Mergulho validado não é apagado; só pode ser retificado por instrutor, com justificativa e com a versão anterior gravada no mesmo lote (`mergulhos/{id}/versoes`).
- Nota sempre com matéria e verificação (VC, VE ou VF); só a coordenação altera ou exclui avaliações.
- Avisos de segurança do CEP ficam gravados no mergulho e não podem ser apagados.
- Dados clínicos e anexos só para o perfil saúde.
- `resumoProgressao` só é gravado pela equipe da turma e nunca junto com outros campos.
- Conta desativada não entra nem acessa nada; bloqueio temporário após 10 senhas erradas em 15 minutos.

## Arquitetura

- `src/banco.js`: camada de dados com a interface usada pelas telas (`doc`, `collection`, `query`, `onSnapshot`, `writeBatch`...), falando com a API. As telas se atualizam a cada 15 s e logo após cada gravação.
- `src/api.js`: chamadas HTTP (`POST api/index.php`, cabeçalho `X-CMAUT` contra CSRF, sessão por cookie httpOnly).
- `public/api/`: API em PHP (vai para o build). `lib/documentos.php` guarda cada registro como documento JSON na tabela `documentos`, pelo caminho (`turmas/{t}/alunos/{id}`); `lib/regras.php` são as regras; `lib/nucleo.php` sessão, contas e login.
- `calculo/`: cálculos puros (progressão, notas, frequência, segurança) com testes (`npm run testar`).

## Modo offline

- As telas mostram os últimos dados recebidos quando a conexão cai.
- Gravações feitas sem conexão ficam numa fila no aparelho e são enviadas quando o sinal volta; se o servidor recusar (ex.: aptidão vencida), aparece um aviso.
- Criar usuário, trocar senha e retificar mergulho exigem conexão.
- Ao sair, os dados e a fila do aparelho são apagados, pois aparelhos podem ser compartilhados.

## Desenvolvimento

Requer Docker (MySQL 8.0, Apache com PHP 8.3 e phpMyAdmin) e Node no computador de desenvolvimento.

```bash
npm install
npm run ambiente          # sobe MySQL, API e phpMyAdmin (dev/docker-compose.yml)
npm run dev               # app com recarga automática em http://localhost:5173
npm run testar            # testes dos cálculos
npm run ambiente:popular  # cria/recria a turma de teste (dados fictícios; usuários @teste.local, senha teste1234)
npm run ambiente:parar    # derruba os containers (os dados ficam no volume)
npm run ambiente:zerar    # derruba e apaga o banco (na próxima subida o banco.sql é importado de novo)
```

| Serviço | Endereço |
|---|---|
| App (Vite) | http://localhost:5173 (use `npm run dev -- --host` para abrir pela rede) |
| API (Apache + PHP) | http://127.0.0.1:8010/api/index.php |
| phpMyAdmin | http://127.0.0.1:8411 |
| MySQL | 127.0.0.1:3406, banco `cmaut`, usuário `cmaut` / `cmaut-dev` |

Login inicial: `coordenacao@cmaut.local` / `password` (troca obrigatória no primeiro acesso). O Apache usa os mesmos `.htaccess` da Hostinger; o redirecionamento para HTTPS não se aplica a `localhost`.

## Estrutura de dados (caminhos dos documentos)

```
usuarios/{uid}                      nome, email, role, turmas[], turmaId, alunoId, ativo
auditoria/{id}                      histórico legado (somente leitura)
saude/{alunoId}                     observacoes, exames[] (somente saúde)
  documentos/{id}                   nome, caminho do anexo em api/arquivos/
turmas/{turmaId}                    nome, local, inicio, fim, status, curriculo, seguranca, cangas, missoes, enxoval, questionarioAberto
  equipe/{uid}                      nome, role
  fases/{faseId}                    nome, ordem, criterios{notaMinima, habilidades[], mergulhosMinimos, minutosFundoMinimos, exerciciosObrigatorios[], profundidadeMinima}
  alunos/{alunoId}                  dados cadastrais e do certificado, situacao, liberacoes{}, uid, resumoProgressao
  aptidaoStatus/{alunoId}           apto, validade
  atividades/{id}                   titulo, tipo, data, horario, tempos (h-a), assuntoId, docentes, local
  frequencias/{atividadeId}         registros{alunoId: P|F|J}, justificativas{}
  mergulhos/{id}                    um por aluno; status pendente|validado; instrutores[], seguranca, avisosSeguranca[]
    versoes/{id}                    histórico de retificações
  avaliacoes/{id}                   teorica (nota, materiaId, verificacao) | pratica (itens[], tentativa)
  docentes/{id}                     posto, nomeGuerra, nome, re, opm, contato
  questionarios/{alunoId}           respostas da avaliação docente
  enxoval/{alunoId}                 itens{item: true}
  ocorrencias/{id}                  tipo, gravidade, descricao, status
```

Tabelas auxiliares do MySQL: `contas` (e-mail e hash da senha), `sessoes` (hash do token de sessão) e `tentativas_login`.
