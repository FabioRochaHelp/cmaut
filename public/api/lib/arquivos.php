<?php
// Anexos dos dados clínicos (perfil saude). Os arquivos ficam em
// api/arquivos/, pasta bloqueada ao acesso direto (.htaccess): só saem
// pela API, depois da verificação de perfil.
declare(strict_types=1);

const TAMANHO_MAXIMO_ARQUIVO = 10 * 1024 * 1024;
const CAMINHO_ARQUIVO = '/^saude\/[A-Za-z0-9_\-]{1,100}\/[A-Za-z0-9_.\-]{1,160}$/';

function pastaArquivos(): string
{
    return dirname(__DIR__) . '/arquivos';
}

function localDoArquivo(string $caminho): string
{
    if (!preg_match(CAMINHO_ARQUIVO, $caminho) || str_contains($caminho, '..')) {
        throw new ErroApi('invalid-argument', 'Arquivo inválido.');
    }
    return pastaArquivos() . '/' . $caminho;
}

function tipoDoArquivo(string $local): string
{
    if (class_exists('finfo')) {
        return (new finfo(FILEINFO_MIME_TYPE))->file($local) ?: 'application/octet-stream';
    }
    return function_exists('mime_content_type') ? (mime_content_type($local) ?: 'application/octet-stream') : 'application/octet-stream';
}

function exigirSaude(Contexto $c): void
{
    if (!$c->eSaude()) {
        throw new ErroApi('permission-denied', 'Apenas o setor de saúde acessa estes documentos.', 403);
    }
}

function enviarArquivo(Contexto $c, string $alunoId): array
{
    exigirSaude($c);
    if (!preg_match(SEGMENTO_VALIDO, $alunoId)) {
        throw new ErroApi('invalid-argument', 'Aluno inválido.');
    }
    $f = $_FILES['arquivo'] ?? null;
    if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new ErroApi('invalid-argument', 'Falha no envio do arquivo (verifique o tamanho, até 10 MB).');
    }
    if ($f['size'] > TAMANHO_MAXIMO_ARQUIVO) {
        throw new ErroApi('invalid-argument', 'O arquivo precisa ter até 10 MB.');
    }
    $nome = preg_replace('/[^A-Za-z0-9_.\-]/', '_', basename((string) $f['name']));
    $nome = ltrim(substr($nome, -120), '.') ?: 'arquivo';
    $caminho = sprintf('saude/%s/%d-%s', $alunoId, agoraMs(), $nome);
    $destino = localDoArquivo($caminho);
    if (!is_dir(dirname($destino)) && !mkdir(dirname($destino), 0750, true)) {
        throw new ErroApi('internal', 'Não foi possível criar a pasta de arquivos.', 500);
    }
    if (!move_uploaded_file($f['tmp_name'], $destino)) {
        throw new ErroApi('internal', 'Não foi possível salvar o arquivo.', 500);
    }
    $tipo = tipoDoArquivo($destino);
    return ['caminho' => $caminho, 'tipo' => $tipo, 'tamanho' => (int) $f['size']];
}

function baixarArquivo(Contexto $c, string $caminho): never
{
    exigirSaude($c);
    $local = localDoArquivo($caminho);
    if (!is_file($local)) {
        throw new ErroApi('not-found', 'Arquivo não encontrado.', 404);
    }
    $tipo = tipoDoArquivo($local);
    header_remove('Content-Type');
    header('Content-Type: ' . $tipo);
    header('Content-Length: ' . filesize($local));
    header('Content-Disposition: inline; filename="' . basename($local) . '"');
    readfile($local);
    exit;
}

function apagarArquivo(Contexto $c, string $caminho): void
{
    exigirSaude($c);
    $local = localDoArquivo($caminho);
    if (is_file($local)) {
        unlink($local);
    }
}
