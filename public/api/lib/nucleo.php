<?php
// Núcleo da API: configuração, conexão (PDO), erros, sessão e contas.
declare(strict_types=1);

final class ErroApi extends Exception
{
    public function __construct(public string $codigo, string $mensagem, public int $status = 400)
    {
        parent::__construct($mensagem);
    }
}

const COOKIE_SESSAO = 'cmaut_sessao';
const DURACAO_SESSAO = 30 * 86400; // 30 dias, renovada com o uso
const LIMITE_FALHAS_EMAIL = 10;    // tentativas erradas por e-mail em 15 min
const LIMITE_FALHAS_IP = 30;       // tentativas erradas por IP em 15 min
const JANELA_FALHAS = 15 * 60;

function config(): array
{
    static $c = null;
    if ($c === null) {
        $arquivo = dirname(__DIR__) . '/config.php';
        if (!is_file($arquivo)) {
            throw new ErroApi('unavailable', 'API não configurada: copie api/config.exemplo.php para api/config.php e informe os dados do banco.', 503);
        }
        $c = require $arquivo;
    }
    return $c;
}

function pdo(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        try {
            $pdo = new PDO($c['dsn'], $c['usuario'] ?? null, $c['senha'] ?? null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
        } catch (PDOException $e) {
            error_log('cmaut: falha ao conectar no banco: ' . $e->getMessage());
            throw new ErroApi('unavailable', 'Não foi possível conectar ao banco de dados. Verifique api/config.php.', 503);
        }
    }
    return $pdo;
}

function agoraMs(): int
{
    return (int) floor(microtime(true) * 1000);
}

function novoId(int $tamanho = 20): string
{
    $c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    $id = '';
    for ($i = 0; $i < $tamanho; $i++) {
        $id .= $c[random_int(0, strlen($c) - 1)];
    }
    return $id;
}

// ---------- Sessão (tabela sessoes; o cookie guarda só o token) ----------

function https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function gravarCookie(string $valor, int $expira): void
{
    setcookie(COOKIE_SESSAO, $valor, [
        'expires' => $expira,
        'path' => '/',
        'secure' => https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function criarSessao(string $uid): void
{
    $token = bin2hex(random_bytes(32));
    $expira = time() + DURACAO_SESSAO;
    pdo()->prepare('INSERT INTO sessoes (token_hash, uid, expira_em, criado_em) VALUES (?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $uid, $expira, time()]);
    gravarCookie($token, $expira);
}

function encerrarSessao(): void
{
    $token = $_COOKIE[COOKIE_SESSAO] ?? '';
    if ($token !== '') {
        pdo()->prepare('DELETE FROM sessoes WHERE token_hash = ?')->execute([hash('sha256', $token)]);
    }
    gravarCookie('', time() - 3600);
}

// Conta logada: ['uid', 'email', 'deveTrocarSenha', 'dados' (usuarios/{uid} ou null)]
function contaAtual(): ?array
{
    static $conta = false;
    if ($conta !== false) {
        return $conta;
    }
    $conta = null;
    $token = $_COOKIE[COOKIE_SESSAO] ?? '';
    if ($token === '' || strlen($token) > 128) {
        return null;
    }
    $hash = hash('sha256', $token);
    $st = pdo()->prepare(
        'SELECT s.uid, s.expira_em, c.email, c.deve_trocar_senha FROM sessoes s JOIN contas c ON c.uid = s.uid WHERE s.token_hash = ?'
    );
    $st->execute([$hash]);
    $linha = $st->fetch();
    if (!$linha || (int) $linha['expira_em'] < time()) {
        return null;
    }
    // Renova a sessão quando falta menos de 29 dias
    if ((int) $linha['expira_em'] - time() < DURACAO_SESSAO - 86400) {
        $expira = time() + DURACAO_SESSAO;
        pdo()->prepare('UPDATE sessoes SET expira_em = ? WHERE token_hash = ?')->execute([$expira, $hash]);
        gravarCookie($token, $expira);
    }
    $conta = [
        'uid' => $linha['uid'],
        'email' => $linha['email'],
        'deveTrocarSenha' => (bool) $linha['deve_trocar_senha'],
        'dados' => lerDocumento('usuarios/' . $linha['uid']),
    ];
    return $conta;
}

function exigirLogin(): array
{
    $conta = contaAtual();
    if (!$conta) {
        throw new ErroApi('unauthenticated', 'Sessão encerrada. Entre novamente.', 401);
    }
    return $conta;
}

function perfilDaConta(?array $conta): string
{
    $d = $conta['dados'] ?? null;
    if (!$d || campo($d, 'ativo', true) !== true) {
        return '';
    }
    $role = campo($d, 'role', '');
    return is_string($role) ? $role : '';
}

function resumoSessao(?array $conta): ?array
{
    if (!$conta) {
        return null;
    }
    return ['uid' => $conta['uid'], 'email' => $conta['email'], 'deveTrocarSenha' => $conta['deveTrocarSenha']];
}

// ---------- Contas ----------

function validarSenha(string $senha): void
{
    if (mb_strlen($senha) < 8) {
        throw new ErroApi('auth/weak-password', 'A senha precisa ter ao menos 8 caracteres.');
    }
}

function entrar(string $email, string $senha): array
{
    $email = mb_strtolower(trim($email));
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $desde = time() - JANELA_FALHAS;
    $st = pdo()->prepare('SELECT (SELECT COUNT(*) FROM tentativas_login WHERE email = ? AND em > ?) AS por_email, (SELECT COUNT(*) FROM tentativas_login WHERE ip = ? AND em > ?) AS por_ip');
    $st->execute([$email, $desde, $ip, $desde]);
    $falhas = $st->fetch();
    if ((int) $falhas['por_email'] >= LIMITE_FALHAS_EMAIL || (int) $falhas['por_ip'] >= LIMITE_FALHAS_IP) {
        throw new ErroApi('auth/too-many-requests', 'Muitas tentativas. Aguarde alguns minutos e tente novamente.', 429);
    }

    $st = pdo()->prepare('SELECT uid, senha_hash, deve_trocar_senha FROM contas WHERE email = ?');
    $st->execute([$email]);
    $conta = $st->fetch();
    if (!$conta || !password_verify($senha, $conta['senha_hash'])) {
        pdo()->prepare('INSERT INTO tentativas_login (email, ip, em) VALUES (?, ?, ?)')->execute([$email, $ip, time()]);
        throw new ErroApi('auth/invalid-credential', 'E-mail ou senha incorretos.', 401);
    }
    $dados = lerDocumento('usuarios/' . $conta['uid']);
    if ($dados && campo($dados, 'ativo', true) === false) {
        throw new ErroApi('auth/user-disabled', 'Esta conta foi desativada pela coordenação.', 403);
    }
    if (password_needs_rehash($conta['senha_hash'], PASSWORD_DEFAULT)) {
        pdo()->prepare('UPDATE contas SET senha_hash = ? WHERE uid = ?')->execute([password_hash($senha, PASSWORD_DEFAULT), $conta['uid']]);
    }
    pdo()->prepare('DELETE FROM tentativas_login WHERE email = ? OR em < ?')->execute([$email, $desde]);
    criarSessao($conta['uid']);
    return ['uid' => $conta['uid'], 'email' => $email, 'deveTrocarSenha' => (bool) $conta['deve_trocar_senha']];
}

function trocarSenha(array $conta, string $atual, string $nova): void
{
    $st = pdo()->prepare('SELECT senha_hash FROM contas WHERE uid = ?');
    $st->execute([$conta['uid']]);
    $hash = $st->fetchColumn();
    if (!$hash || !password_verify($atual, $hash)) {
        throw new ErroApi('auth/invalid-credential', 'A senha atual não confere.', 400);
    }
    validarSenha($nova);
    if ($nova === $atual) {
        throw new ErroApi('auth/weak-password', 'A nova senha precisa ser diferente da atual.');
    }
    pdo()->prepare('UPDATE contas SET senha_hash = ?, deve_trocar_senha = 0, atualizado_em = ? WHERE uid = ?')
        ->execute([password_hash($nova, PASSWORD_DEFAULT), time(), $conta['uid']]);
    // Encerra as outras sessões da conta
    $token = $_COOKIE[COOKIE_SESSAO] ?? '';
    pdo()->prepare('DELETE FROM sessoes WHERE uid = ? AND token_hash <> ?')->execute([$conta['uid'], hash('sha256', $token)]);
}

function exigirCoordenacao(array $conta): void
{
    if (perfilDaConta($conta) !== 'coordenador') {
        throw new ErroApi('permission-denied', 'Apenas a coordenação pode fazer esta operação.', 403);
    }
}

function criarConta(array $conta, string $email, string $senha): string
{
    exigirCoordenacao($conta);
    $email = mb_strtolower(trim($email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new ErroApi('auth/invalid-email', 'E-mail inválido.');
    }
    validarSenha($senha);
    $st = pdo()->prepare('SELECT 1 FROM contas WHERE email = ?');
    $st->execute([$email]);
    if ($st->fetchColumn()) {
        throw new ErroApi('auth/email-already-in-use', 'Já existe uma conta com este e-mail.');
    }
    $uid = novoId(28);
    pdo()->prepare('INSERT INTO contas (uid, email, senha_hash, deve_trocar_senha, criado_em, atualizado_em) VALUES (?, ?, ?, 1, ?, ?)')
        ->execute([$uid, $email, password_hash($senha, PASSWORD_DEFAULT), time(), time()]);
    return $uid;
}

// A coordenação define uma senha provisória (substitui o "esqueci a senha" por e-mail)
function redefinirSenhaDe(array $conta, string $uid, string $senha): void
{
    exigirCoordenacao($conta);
    validarSenha($senha);
    $st = pdo()->prepare('UPDATE contas SET senha_hash = ?, deve_trocar_senha = 1, atualizado_em = ? WHERE uid = ?');
    $st->execute([password_hash($senha, PASSWORD_DEFAULT), time(), $uid]);
    if ($st->rowCount() === 0) {
        throw new ErroApi('not-found', 'Conta não encontrada.', 404);
    }
    pdo()->prepare('DELETE FROM sessoes WHERE uid = ?')->execute([$uid]);
}
