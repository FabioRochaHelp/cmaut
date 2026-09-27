<?php
// API do sistema do Curso de Mergulho Autônomo (PHP + MySQL).
// Uma única rota: POST api/index.php com JSON { "acao": ..., ... }.
// Envios de arquivo usam multipart/form-data com o campo "acao".
declare(strict_types=1);

require __DIR__ . '/lib/nucleo.php';
require __DIR__ . '/lib/documentos.php';
require __DIR__ . '/lib/regras.php';
require __DIR__ . '/lib/arquivos.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function responder(mixed $resultado): never
{
    echo json_encode(['resultado' => $resultado], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function saidaDocumento(string $caminho, ?stdClass $dados): ?array
{
    if ($dados === null) {
        return null;
    }
    return ['id' => substr($caminho, strrpos($caminho, '/') + 1), 'caminho' => $caminho, 'dados' => $dados];
}

function pedidoTexto(stdClass $p, string $campo): string
{
    $v = $p->{$campo} ?? '';
    if (!is_string($v)) {
        throw new ErroApi('invalid-argument', "Campo $campo inválido.");
    }
    return $v;
}

// ---------- Leitura ----------

function ler(Contexto $c, string $caminho): ?array
{
    validarCaminhoDocumento($caminho);
    $dados = $c->get($caminho);
    if (!permitido($c, 'read', $caminho, $dados, null)) {
        throw new ErroApi('permission-denied', 'Sem permissão para ler este registro.', 403);
    }
    return saidaDocumento($caminho, $dados);
}

function consultar(Contexto $c, stdClass $p): array
{
    $colecao = pedidoTexto($p, 'colecao');
    validarCaminhoColecao($colecao);
    $filtros = [];
    foreach ((array) ($p->filtros ?? []) as $f) {
        if (!is_array($f) || count($f) !== 3 || !is_string($f[0]) || !is_string($f[1])) {
            throw new ErroApi('invalid-argument', 'Filtro inválido.');
        }
        $filtros[] = $f;
    }
    $ordem = [];
    foreach ((array) ($p->ordem ?? []) as $o) {
        if (!is_array($o) || !is_string($o[0] ?? null)) {
            throw new ErroApi('invalid-argument', 'Ordenação inválida.');
        }
        $ordem[] = [$o[0], ($o[1] ?? 'asc') === 'desc' ? 'desc' : 'asc'];
    }
    $limite = isset($p->limite) && is_int($p->limite) ? $p->limite : null;

    // Só entram os documentos que o usuário pode ler
    $visiveis = array_values(array_filter(
        lerColecao($colecao),
        fn ($d) => permitido($c, 'read', $d['caminho'], $d['dados'], null)
    ));
    return array_map(
        fn ($d) => saidaDocumento($d['caminho'], $d['dados']),
        consultarDocumentos($visiveis, $filtros, $ordem, $limite)
    );
}

// ---------- Gravação em lote (atômica) ----------
// ops: [{ tipo: set|update|delete, caminho, dados?, merge? }]
function gravar(Contexto $c, array $ops): void
{
    if (!$ops || count($ops) > 500) {
        throw new ErroApi('invalid-argument', 'Lote de gravação vazio ou grande demais.');
    }
    $estado = [];     // caminho => estado corrente no lote
    $existia = [];    // caminho => existia antes do lote
    $verificar = [];  // [acao, caminho, antes, depois]

    foreach ($ops as $op) {
        if (!($op instanceof stdClass)) {
            throw new ErroApi('invalid-argument', 'Operação inválida.');
        }
        $tipo = $op->tipo ?? '';
        $caminho = is_string($op->caminho ?? null) ? $op->caminho : '';
        validarCaminhoDocumento($caminho);
        if (!array_key_exists($caminho, $estado)) {
            $estado[$caminho] = $c->get($caminho);
            $existia[$caminho] = $estado[$caminho] !== null;
        }
        $antes = $estado[$caminho];
        $dados = $op->dados ?? null;

        switch ($tipo) {
            case 'set':
                if (!($dados instanceof stdClass)) {
                    throw new ErroApi('invalid-argument', 'Dados inválidos.');
                }
                $depois = !empty($op->merge) ? mesclar($antes ?? new stdClass(), $dados) : resolverValor($dados, null)[0];
                break;
            case 'update':
                if (!($dados instanceof stdClass)) {
                    throw new ErroApi('invalid-argument', 'Dados inválidos.');
                }
                if ($antes === null) {
                    throw new ErroApi('not-found', 'Registro não encontrado para atualizar.', 404);
                }
                $depois = atualizar($antes, $dados);
                break;
            case 'delete':
                $depois = null;
                break;
            default:
                throw new ErroApi('invalid-argument', 'Tipo de operação inválido.');
        }
        $acao = $tipo === 'delete' ? 'delete' : ($antes === null ? 'create' : 'update');
        $verificar[] = [$acao, $caminho, $antes, $depois];
        $estado[$caminho] = $depois;
    }

    // As regras enxergam o estado final do lote em getAfter()
    $c->depois = $estado;
    foreach ($verificar as [$acao, $caminho, $antes, $depois]) {
        if (!permitido($c, $acao, $caminho, $antes, $depois)) {
            throw new ErroApi('permission-denied', 'A operação foi bloqueada pelas regras do sistema.', 403);
        }
    }

    $pdo = pdo();
    $pdo->beginTransaction();
    try {
        foreach ($estado as $caminho => $dados) {
            if ($dados === null && !$existia[$caminho]) {
                continue;
            }
            salvarDocumento($caminho, $dados, $existia[$caminho]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

// ---------- Roteamento ----------

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        throw new ErroApi('invalid-argument', 'Use POST.', 405);
    }
    // Cabeçalho próprio: impede chamadas de formulários de outros sites (CSRF)
    if (($_SERVER['HTTP_X_CMAUT'] ?? '') !== '1') {
        throw new ErroApi('permission-denied', 'Requisição recusada.', 403);
    }

    $multipart = str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data');
    if ($multipart) {
        $p = (object) $_POST;
    } else {
        $corpo = file_get_contents('php://input') ?: '{}';
        try {
            $p = json_decode($corpo, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new ErroApi('invalid-argument', 'JSON inválido.');
        }
        if (!($p instanceof stdClass)) {
            throw new ErroApi('invalid-argument', 'Pedido inválido.');
        }
    }
    $acao = is_string($p->acao ?? null) ? $p->acao : '';

    switch ($acao) {
        case 'sessao':
            responder(resumoSessao(contaAtual()));

        case 'entrar':
            responder(entrar(pedidoTexto($p, 'email'), pedidoTexto($p, 'senha')));

        case 'sair':
            encerrarSessao();
            responder(true);
    }

    $conta = exigirLogin();
    $c = new Contexto($conta);

    switch ($acao) {
        case 'trocarSenha':
            trocarSenha($conta, pedidoTexto($p, 'atual'), pedidoTexto($p, 'nova'));
            responder(true);

        case 'criarConta':
            responder(['uid' => criarConta($conta, pedidoTexto($p, 'email'), pedidoTexto($p, 'senha'))]);

        case 'redefinirSenha':
            redefinirSenhaDe($conta, pedidoTexto($p, 'uid'), pedidoTexto($p, 'senha'));
            responder(true);

        case 'ler':
            responder(ler($c, pedidoTexto($p, 'caminho')));

        case 'consultar':
            responder(consultar($c, $p));

        // Várias leituras numa requisição (atualização periódica das telas)
        case 'lote':
            $saida = [];
            foreach ((array) ($p->pedidos ?? []) as $pedido) {
                try {
                    if (!($pedido instanceof stdClass)) {
                        throw new ErroApi('invalid-argument', 'Pedido inválido.');
                    }
                    $saida[] = ['resultado' => ($pedido->acao ?? '') === 'ler'
                        ? ler($c, pedidoTexto($pedido, 'caminho'))
                        : consultar($c, $pedido)];
                } catch (ErroApi $e) {
                    $saida[] = ['erro' => ['code' => $e->codigo, 'message' => $e->getMessage()]];
                }
            }
            responder($saida);

        case 'gravar':
            gravar($c, is_array($p->ops ?? null) ? $p->ops : []);
            responder(true);

        case 'enviarArquivo':
            responder(enviarArquivo($c, pedidoTexto($p, 'alunoId')));

        case 'baixarArquivo':
            baixarArquivo($c, pedidoTexto($p, 'caminho'));

        case 'apagarArquivo':
            apagarArquivo($c, pedidoTexto($p, 'caminho'));
            responder(true);
    }
    throw new ErroApi('invalid-argument', 'Ação desconhecida.', 404);
} catch (ErroApi $e) {
    http_response_code($e->status);
    echo json_encode(['erro' => ['code' => $e->codigo, 'message' => $e->getMessage()]], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('cmaut: ' . $e);
    http_response_code(500);
    echo json_encode(['erro' => ['code' => 'internal', 'message' => 'Erro interno no servidor.']], JSON_UNESCAPED_UNICODE);
}
