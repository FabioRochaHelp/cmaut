<?php
// Armazenamento de documentos no MySQL, com a mesma estrutura de caminhos
// do app (ex.: turmas/{t}/alunos/{id}). Cada documento é uma linha da tabela
// documentos com os dados em JSON. Mapas são stdClass e listas, arrays PHP.
//
// Valores especiais no JSON:
//   {"__ts": ms}                    data/hora (Timestamp do app)
//   {"__op": "agora"}               carimbo do servidor (serverTimestamp)
//   {"__op": "apagar"}              remove o campo (deleteField)
//   {"__op": "unir", "valores": []} acrescenta à lista sem repetir (arrayUnion)
//   {"__op": "remover", "valores": []} retira da lista (arrayRemove)
declare(strict_types=1);

const SEGMENTO_VALIDO = '/^[A-Za-z0-9_\-]{1,100}$/';

// ---------- Caminhos ----------

function segmentos(string $caminho): array
{
    $s = explode('/', $caminho);
    foreach ($s as $parte) {
        if (!preg_match(SEGMENTO_VALIDO, $parte)) {
            throw new ErroApi('invalid-argument', 'Caminho inválido.');
        }
    }
    return $s;
}

function validarCaminhoDocumento(string $caminho): array
{
    $s = segmentos($caminho);
    if (count($s) % 2 !== 0 || count($s) > 8) {
        throw new ErroApi('invalid-argument', 'Caminho de documento inválido.');
    }
    return $s;
}

function validarCaminhoColecao(string $caminho): array
{
    $s = segmentos($caminho);
    if (count($s) % 2 !== 1 || count($s) > 7) {
        throw new ErroApi('invalid-argument', 'Caminho de coleção inválido.');
    }
    return $s;
}

function colecaoDe(string $caminho): string
{
    return substr($caminho, 0, (int) strrpos($caminho, '/'));
}

// ---------- Valores ----------

function ehTs(mixed $v): bool
{
    return $v instanceof stdClass && property_exists($v, '__ts') && count(get_object_vars($v)) === 1;
}

function ehOp(mixed $v): bool
{
    return $v instanceof stdClass && property_exists($v, '__op');
}

function ehMapa(mixed $v): bool
{
    return $v instanceof stdClass && !ehTs($v) && !ehOp($v);
}

function ehNumero(mixed $v): bool
{
    return is_int($v) || is_float($v);
}

function tsMs(mixed $v): ?float
{
    return ehTs($v) && ehNumero($v->__ts) ? (float) $v->__ts : null;
}

// Campo de um mapa (aceita caminho com pontos: "a.b")
function campo(?stdClass $mapa, string $nome, mixed $padrao = null): mixed
{
    $atual = $mapa;
    foreach (explode('.', $nome) as $parte) {
        if (!($atual instanceof stdClass) || !property_exists($atual, $parte)) {
            return $padrao;
        }
        $atual = $atual->{$parte};
    }
    return $atual;
}

function temCampo(?stdClass $mapa, string $nome): bool
{
    return $mapa instanceof stdClass && property_exists($mapa, $nome);
}

// Igualdade profunda (mapas independem da ordem das chaves)
function iguais(mixed $a, mixed $b): bool
{
    if ($a instanceof stdClass || $b instanceof stdClass) {
        if (!($a instanceof stdClass) || !($b instanceof stdClass)) {
            return false;
        }
        $va = get_object_vars($a);
        $vb = get_object_vars($b);
        if (count($va) !== count($vb)) {
            return false;
        }
        foreach ($va as $k => $v) {
            if (!array_key_exists($k, $vb) || !iguais($v, $vb[$k])) {
                return false;
            }
        }
        return true;
    }
    if (is_array($a) || is_array($b)) {
        if (!is_array($a) || !is_array($b) || count($a) !== count($b)) {
            return false;
        }
        foreach (array_values($a) as $i => $v) {
            if (!iguais($v, array_values($b)[$i])) {
                return false;
            }
        }
        return true;
    }
    if (ehNumero($a) && ehNumero($b)) {
        return (float) $a === (float) $b;
    }
    return $a === $b;
}

function copiar(mixed $v): mixed
{
    if ($v instanceof stdClass) {
        $c = new stdClass();
        foreach (get_object_vars($v) as $k => $x) {
            $c->{$k} = copiar($x);
        }
        return $c;
    }
    if (is_array($v)) {
        return array_map('copiar', $v);
    }
    return $v;
}

// Resolve os marcadores (__op) de um valor, dado o valor anterior do campo.
// Retorna [valor, apagar?]
function resolverValor(mixed $novo, mixed $anterior): array
{
    if (ehOp($novo)) {
        switch ($novo->__op) {
            case 'agora':
                return [(object) ['__ts' => agoraMs()], false];
            case 'apagar':
                return [null, true];
            case 'unir':
            case 'remover':
                $lista = is_array($anterior) ? $anterior : [];
                $valores = is_array($novo->valores ?? null) ? $novo->valores : [];
                if ($novo->__op === 'unir') {
                    foreach ($valores as $v) {
                        $existe = false;
                        foreach ($lista as $x) {
                            if (iguais($x, $v)) {
                                $existe = true;
                                break;
                            }
                        }
                        if (!$existe) {
                            $lista[] = $v;
                        }
                    }
                } else {
                    $lista = array_values(array_filter($lista, function ($x) use ($valores) {
                        foreach ($valores as $v) {
                            if (iguais($x, $v)) {
                                return false;
                            }
                        }
                        return true;
                    }));
                }
                return [$lista, false];
        }
        throw new ErroApi('invalid-argument', 'Operação de campo desconhecida.');
    }
    if ($novo instanceof stdClass && !ehTs($novo)) {
        $mapa = new stdClass();
        foreach (get_object_vars($novo) as $k => $v) {
            [$r, $apagar] = resolverValor($v, null);
            if (!$apagar) {
                $mapa->{$k} = $r;
            }
        }
        return [$mapa, false];
    }
    if (is_array($novo)) {
        return [array_map(fn ($v) => resolverValor($v, null)[0], array_values($novo)), false];
    }
    return [$novo, false];
}

// set com merge: mescla mapas em profundidade
function mesclar(stdClass $base, stdClass $novo): stdClass
{
    $r = copiar($base);
    foreach (get_object_vars($novo) as $k => $v) {
        $anterior = property_exists($r, (string) $k) ? $r->{$k} : null;
        if (ehMapa($v) && ehMapa($anterior)) {
            $r->{$k} = mesclar($anterior, $v);
            continue;
        }
        [$valor, $apagar] = resolverValor($v, $anterior);
        if ($apagar) {
            unset($r->{$k});
        } else {
            $r->{$k} = $valor;
        }
    }
    return $r;
}

// update: chaves do primeiro nível podem ser caminhos com pontos ("liberacoes.f1")
function atualizar(stdClass $base, stdClass $alteracoes): stdClass
{
    $r = copiar($base);
    foreach (get_object_vars($alteracoes) as $chave => $v) {
        $partes = explode('.', (string) $chave);
        $ultimo = array_pop($partes);
        $alvo = $r;
        foreach ($partes as $p) {
            if (!property_exists($alvo, $p) || !ehMapa($alvo->{$p})) {
                $alvo->{$p} = new stdClass();
            }
            $alvo = $alvo->{$p};
        }
        $anterior = property_exists($alvo, $ultimo) ? $alvo->{$ultimo} : null;
        [$valor, $apagar] = resolverValor($v, $anterior);
        if ($apagar) {
            unset($alvo->{$ultimo});
        } else {
            $alvo->{$ultimo} = $valor;
        }
    }
    return $r;
}

// ---------- Leitura e gravação ----------

function decodificar(string $json): stdClass
{
    $v = json_decode($json, false, 512, JSON_THROW_ON_ERROR);
    return $v instanceof stdClass ? $v : new stdClass();
}

function codificar(mixed $v): string
{
    return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

function lerDocumento(string $caminho): ?stdClass
{
    $st = pdo()->prepare('SELECT dados FROM documentos WHERE caminho = ?');
    $st->execute([$caminho]);
    $json = $st->fetchColumn();
    return $json === false ? null : decodificar($json);
}

function lerColecao(string $colecao): array
{
    $st = pdo()->prepare('SELECT caminho, id, dados FROM documentos WHERE colecao = ?');
    $st->execute([$colecao]);
    $docs = [];
    foreach ($st->fetchAll() as $l) {
        $docs[] = ['caminho' => $l['caminho'], 'id' => $l['id'], 'dados' => decodificar($l['dados'])];
    }
    return $docs;
}

function salvarDocumento(string $caminho, ?stdClass $dados, bool $existia): void
{
    if ($dados === null) {
        pdo()->prepare('DELETE FROM documentos WHERE caminho = ?')->execute([$caminho]);
        return;
    }
    $json = codificar($dados);
    if ($existia) {
        pdo()->prepare('UPDATE documentos SET dados = ?, atualizado_em = ? WHERE caminho = ?')->execute([$json, agoraMs(), $caminho]);
    } else {
        $id = substr($caminho, strrpos($caminho, '/') + 1);
        pdo()->prepare('INSERT INTO documentos (caminho, colecao, id, dados, atualizado_em) VALUES (?, ?, ?, ?, ?)')
            ->execute([$caminho, colecaoDe($caminho), $id, $json, agoraMs()]);
    }
}

// ---------- Consultas ----------

// Ordem entre tipos diferentes: nulo < booleano < número < data < texto < lista < mapa
function comparar(mixed $a, mixed $b): int
{
    $tipo = function ($v) {
        if ($v === null) return 0;
        if (is_bool($v)) return 1;
        if (ehNumero($v)) return 2;
        if (ehTs($v)) return 3;
        if (is_string($v)) return 4;
        if (is_array($v)) return 5;
        return 6;
    };
    $ta = $tipo($a);
    $tb = $tipo($b);
    if ($ta !== $tb) return $ta <=> $tb;
    if ($ta === 3) return tsMs($a) <=> tsMs($b);
    if ($ta === 4) return strcmp($a, $b);
    if ($ta <= 2) return $a <=> $b;
    return 0;
}

function atendeFiltro(stdClass $dados, array $filtro): bool
{
    [$nome, $op, $valor] = $filtro;
    $existe = true;
    $atual = $dados;
    foreach (explode('.', (string) $nome) as $parte) {
        if (!($atual instanceof stdClass) || !property_exists($atual, $parte)) {
            $existe = false;
            break;
        }
        $atual = $atual->{$parte};
    }
    if (!$existe) {
        return false;
    }
    switch ($op) {
        case '==': return iguais($atual, $valor);
        case '!=': return !iguais($atual, $valor);
        case '<': return comparar($atual, $valor) < 0;
        case '<=': return comparar($atual, $valor) <= 0;
        case '>': return comparar($atual, $valor) > 0;
        case '>=': return comparar($atual, $valor) >= 0;
        case 'in':
            foreach ((array) $valor as $v) {
                if (iguais($atual, $v)) return true;
            }
            return false;
        case 'array-contains':
            if (!is_array($atual)) return false;
            foreach ($atual as $v) {
                if (iguais($v, $valor)) return true;
            }
            return false;
    }
    throw new ErroApi('invalid-argument', 'Filtro não suportado: ' . $op);
}

// filtros: [[campo, op, valor]]; ordem: [[campo, 'asc'|'desc']]
function consultarDocumentos(array $docs, array $filtros, array $ordem, ?int $limite): array
{
    $docs = array_values(array_filter($docs, function ($d) use ($filtros) {
        foreach ($filtros as $f) {
            if (!atendeFiltro($d['dados'], $f)) return false;
        }
        return true;
    }));
    if ($ordem) {
        // Como no Firestore, documentos sem o campo ordenado ficam de fora
        $docs = array_values(array_filter($docs, function ($d) use ($ordem) {
            foreach ($ordem as [$nome]) {
                if (campo($d['dados'], (string) $nome, "\0ausente") === "\0ausente") return false;
            }
            return true;
        }));
        usort($docs, function ($x, $y) use ($ordem) {
            foreach ($ordem as [$nome, $dir]) {
                $c = comparar(campo($x['dados'], (string) $nome), campo($y['dados'], (string) $nome));
                if ($c !== 0) return $dir === 'desc' ? -$c : $c;
            }
            return strcmp($x['id'], $y['id']);
        });
    }
    if ($limite !== null && $limite >= 0) {
        $docs = array_slice($docs, 0, $limite);
    }
    return $docs;
}
