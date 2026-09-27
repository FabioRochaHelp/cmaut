<?php
// =====================================================================
// Regras de segurança e de negócio (fonte da verdade).
// Tradução das antigas regras do Firestore: toda leitura e gravação da
// API passa por permitido(). Nada aqui depende da interface.
//
// Perfis (campo "role" em usuarios/{uid}): coordenador, instrutor,
// monitor, saude, comando, aluno. Usuário com ativo == false perde todo
// acesso. Só a coordenação grava em usuarios.
//
// Regras de negócio garantidas aqui:
//  - Mergulho só é registrado para aluno com aptidão médica válida.
//  - Mergulho validado não pode ser apagado; alteração só por
//    retificação de instrutor, que exige guardar a versão anterior.
//  - Só instrutor da turma (ou coordenador) valida mergulhos e lança
//    avaliações; monitor apenas registra (pendente) e faz chamada.
//  - Nota lançada sempre indica matéria e verificação (VC, VE ou VF).
//  - Medidas de segurança do CEP geram avisos gravados em
//    avisosSeguranca, sem bloquear o registro (e não podem ser apagados).
//  - Dados clínicos (saude) só são visíveis ao perfil saude.
//  - resumoProgressao só é gravado pela equipe da turma (recalculado pelo
//    app a partir dos registros) e nunca junto com outros campos.
// =====================================================================
declare(strict_types=1);

final class Contexto
{
    public string $uid;
    public ?stdClass $eu;          // usuarios/{uid}
    public string $perfil;
    public array $depois = [];     // caminho => estado após as gravações do lote (null = apagado)
    private array $cache = [];

    public function __construct(?array $conta)
    {
        $this->uid = $conta['uid'] ?? '';
        $this->eu = $conta['dados'] ?? null;
        $this->perfil = perfilDaConta($conta);
    }

    // Estado atual (antes do lote), como get() das regras
    public function get(string $caminho): ?stdClass
    {
        if (!array_key_exists($caminho, $this->cache)) {
            $this->cache[$caminho] = lerDocumento($caminho);
        }
        return $this->cache[$caminho];
    }

    // Estado depois do lote, como getAfter()
    public function getAfter(string $caminho): ?stdClass
    {
        return array_key_exists($caminho, $this->depois) ? $this->depois[$caminho] : $this->get($caminho);
    }

    public function logado(): bool { return $this->uid !== ''; }
    public function eCoord(): bool { return $this->perfil === 'coordenador'; }
    public function eComando(): bool { return $this->perfil === 'comando'; }
    public function eSaude(): bool { return $this->perfil === 'saude'; }

    // usuarios/{uid}.turmas e turmas/{t}/equipe são mantidos juntos pela coordenação
    public function naEquipe(string $t): bool
    {
        $turmas = campo($this->eu, 'turmas', []);
        return is_array($turmas) && in_array($t, $turmas, true);
    }
    public function eInstrutor(string $t): bool
    {
        return $this->eCoord() || ($this->perfil === 'instrutor' && $this->naEquipe($t));
    }
    public function eOperador(string $t): bool
    {
        return $this->eCoord() || (in_array($this->perfil, ['instrutor', 'monitor'], true) && $this->naEquipe($t));
    }
    public function leitorGeral(string $t): bool
    {
        return $this->eCoord() || $this->eComando() || (in_array($this->perfil, ['instrutor', 'monitor'], true) && $this->naEquipe($t));
    }
    public function alunoDaTurma(string $t): bool
    {
        return $this->perfil === 'aluno' && campo($this->eu, 'turmaId', '') === $t;
    }
    public function meuAlunoId(): string
    {
        $id = campo($this->eu, 'alunoId', '');
        return is_string($id) ? $id : '';
    }
    public function eOProprioAluno(string $t, string $alunoId): bool
    {
        return $this->alunoDaTurma($t) && $this->meuAlunoId() === $alunoId;
    }

    public function aptoValido(string $t, mixed $alunoId): bool
    {
        if (!is_string($alunoId) || !preg_match(SEGMENTO_VALIDO, $alunoId)) {
            return false;
        }
        $a = $this->get("turmas/$t/aptidaoStatus/$alunoId");
        return $a !== null && campo($a, 'apto') === true && (tsMs(campo($a, 'validade')) ?? 0) > agoraMs();
    }
}

// Campos de primeiro nível que mudaram entre dois estados
function camposAlterados(?stdClass $antes, ?stdClass $depois): array
{
    $a = $antes ? get_object_vars($antes) : [];
    $d = $depois ? get_object_vars($depois) : [];
    $mudou = [];
    foreach (array_unique(array_merge(array_keys($a), array_keys($d))) as $k) {
        if (!array_key_exists($k, $a) || !array_key_exists($k, $d) || !iguais($a[$k], $d[$k])) {
            $mudou[] = (string) $k;
        }
    }
    return $mudou;
}

function somente(array $mudou, array $permitidos): bool
{
    return count(array_diff($mudou, $permitidos)) === 0;
}

function algum(array $mudou, array $proibidos): bool
{
    return count(array_intersect($mudou, $proibidos)) > 0;
}

function texto(mixed $v): bool { return is_string($v); }

function mergulhoValido(?stdClass $d): bool
{
    $prof = campo($d, 'profundidadeMax');
    $tempo = campo($d, 'tempoFundo');
    $data = campo($d, 'data');
    return texto(campo($d, 'alunoId'))
        && texto(campo($d, 'faseId'))
        && texto($data) && mb_strlen($data) === 10
        && ehNumero($prof) && $prof >= 0 && $prof <= 60
        && ehNumero($tempo) && $tempo > 0 && $tempo <= 300;
}

function usuarioValido(Contexto $c, string $uid, ?stdClass $d): bool
{
    $role = campo($d, 'role');
    return in_array($role, ['coordenador', 'instrutor', 'monitor', 'saude', 'comando', 'aluno'], true)
        && texto(campo($d, 'nome')) && texto(campo($d, 'email'))
        && is_bool(campo($d, 'ativo'))
        // O coordenador não pode rebaixar nem desativar a própria conta
        && ($uid !== $c->uid || ($role === 'coordenador' && campo($d, 'ativo') === true));
}

const CAMPOS_RETIFICAVEIS = [
    'data', 'faseId', 'local', 'ambiente', 'entrada', 'saida', 'profundidadeMax',
    'tempoFundo', 'cilindro', 'pressaoInicial', 'pressaoFinal', 'visibilidade',
    'temperatura', 'paradaSeguranca', 'descompressao', 'observacoes',
    'assuntoId', 'noturno', 'roupaSeca', 'embarcado',
    'retificado', 'ultimaRetificacao',
];

// $acao: read | create | update | delete. $antes/$depois: documento antes e depois (null se não existe)
function permitido(Contexto $c, string $acao, string $caminho, ?stdClass $antes, ?stdClass $depois): bool
{
    if (!$c->logado()) {
        return false;
    }
    $s = explode('/', $caminho);
    $n = count($s);
    $ler = $acao === 'read';
    $gravar = !$ler;
    $d = $depois; // request.resource.data
    $r = $antes;  // resource.data

    // ---------- Usuários ----------
    if ($s[0] === 'usuarios' && $n === 2) {
        if ($ler) return $c->uid === $s[1] || $c->eCoord();
        if ($acao === 'delete') return false;
        return $c->eCoord() && usuarioValido($c, $s[1], $d);
    }

    // ---------- Auditoria (histórico legado, somente leitura) ----------
    if ($s[0] === 'auditoria' && $n === 2) {
        return $ler && ($c->eCoord() || $c->eComando());
    }

    // ---------- Dados clínicos ----------
    if ($s[0] === 'saude') {
        return $c->eSaude();
    }

    if ($s[0] !== 'turmas') {
        return false;
    }
    $t = $s[1];

    // ---------- Turma ----------
    if ($n === 2) {
        if ($ler) return $c->leitorGeral($t) || $c->eSaude() || $c->alunoDaTurma($t);
        if ($acao === 'delete') return false;
        return $c->eCoord();
    }

    $sub = $s[2];
    $id = $s[3] ?? '';

    if ($n === 6 && $sub === 'mergulhos' && $s[4] === 'versoes') {
        $versaoId = $s[5];
        if ($ler) return $c->leitorGeral($t);
        if ($acao !== 'create') return false;
        $mergulho = "turmas/$t/mergulhos/$id";
        $atual = $c->get($mergulho);
        return $c->eInstrutor($t)
            && campo($d, 'por') === $c->uid
            && $atual !== null
            && iguais(campo($d, 'dadosAnteriores'), $atual)
            && campo($c->getAfter($mergulho), 'ultimaRetificacao.versaoId') === $versaoId;
    }

    if ($n !== 4) {
        return false;
    }
    $mudou = $acao === 'update' ? camposAlterados($r, $d) : [];

    switch ($sub) {
        // Equipe: mantida pela coordenação (tela Usuários e equipe)
        case 'equipe':
            return $ler ? ($c->leitorGeral($t) || $c->eSaude()) : $c->eCoord();

        case 'fases':
            return $ler ? ($c->leitorGeral($t) || $c->eSaude() || $c->alunoDaTurma($t)) : $c->eCoord();

        case 'alunos':
            if ($ler) return $c->leitorGeral($t) || $c->eSaude() || $c->eOProprioAluno($t, $id);
            if ($acao === 'create') return $c->eCoord() && !temCampo($d, 'resumoProgressao');
            if ($acao === 'update') {
                return ($c->eCoord() && !in_array('resumoProgressao', $mudou, true))
                    // Recálculo da progressão feito pelo app após cada lançamento
                    || ($c->eOperador($t) && somente($mudou, ['resumoProgressao']));
            }
            return false;

        // Status de aptidão (sem conteúdo clínico)
        case 'aptidaoStatus':
            if ($ler) return $c->leitorGeral($t) || $c->eSaude() || $c->eOProprioAluno($t, $id);
            if ($acao === 'delete') return $c->eSaude();
            return $c->eSaude() && is_bool(campo($d, 'apto')) && ehTs(campo($d, 'validade'));

        // tempos = horas-aula (tempos de 45 min) usadas na frequência e na carga lecionada
        case 'atividades':
            if ($ler) return $c->leitorGeral($t);
            if ($acao === 'delete') return $c->eCoord();
            $tempos = campo($d, 'tempos');
            return $c->eInstrutor($t)
                && (!temCampo($d, 'tempos') || (ehNumero($tempos) && $tempos >= 0 && $tempos <= 16));

        // Um documento por atividade: registros = { alunoId: 'P' | 'F' | 'J' }
        case 'frequencias':
            if ($ler) return $c->leitorGeral($t);
            if ($acao === 'delete') return $c->eCoord();
            return $c->eOperador($t) && ehMapa(campo($d, 'registros'));

        // Logbook: um documento por aluno por mergulho
        case 'mergulhos':
            if ($ler) {
                return $c->leitorGeral($t)
                    || ($c->alunoDaTurma($t) && campo($r, 'alunoId') === $c->meuAlunoId());
            }
            if ($acao === 'create') {
                return $c->eOperador($t)
                    && campo($d, 'status') === 'pendente'
                    && campo($d, 'criadoPor') === $c->uid
                    && mergulhoValido($d)
                    && $c->aptoValido($t, campo($d, 'alunoId'));
            }
            if ($acao === 'delete') {
                return $c->eInstrutor($t) && campo($r, 'status') === 'pendente';
            }
            // Validação pelo instrutor: muda apenas o status e os dados de validação
            if ($c->eInstrutor($t)
                && campo($r, 'status') === 'pendente'
                && campo($d, 'status') === 'validado'
                && campo($d, 'validadoPor') === $c->uid
                && somente($mudou, ['status', 'validadoPor', 'validadoPorNome', 'validadoEm'])) {
                return true;
            }
            // Edição enquanto pendente (autor ou instrutor)
            if ($c->eOperador($t)
                && campo($r, 'status') === 'pendente'
                && campo($d, 'status') === 'pendente'
                && (campo($r, 'criadoPor') === $c->uid || $c->eInstrutor($t))
                && !algum($mudou, ['alunoId', 'criadoPor', 'criadoEm', 'validadoPor', 'validadoEm', 'avisosSeguranca'])
                && mergulhoValido($d)) {
                return true;
            }
            // Retificação de mergulho validado: exige gravar, no mesmo lote,
            // a versão anterior em versoes/{ultimaRetificacao.versaoId}
            $versaoId = campo($d, 'ultimaRetificacao.versaoId');
            $justificativa = campo($d, 'ultimaRetificacao.justificativa');
            return $c->eInstrutor($t)
                && campo($r, 'status') === 'validado'
                && campo($d, 'status') === 'validado'
                && somente($mudou, CAMPOS_RETIFICAVEIS)
                && campo($d, 'retificado') === true
                && campo($d, 'ultimaRetificacao.por') === $c->uid
                && texto($justificativa) && mb_strlen($justificativa) >= 10
                && texto($versaoId) && preg_match(SEGMENTO_VALIDO, $versaoId)
                && $c->getAfter("$caminho/versoes/$versaoId") !== null
                && mergulhoValido($d);

        // Cada lançamento é um documento novo; alteração só pela coordenação.
        // Nota (tipo teorica): por matéria do currículo, como VC, VE ou VF (CEP).
        case 'avaliacoes':
            if ($ler) {
                return $c->leitorGeral($t)
                    || ($c->alunoDaTurma($t) && campo($r, 'alunoId') === $c->meuAlunoId());
            }
            if ($acao !== 'create') return $c->eCoord();
            $tipo = campo($d, 'tipo');
            $nota = campo($d, 'nota');
            $materia = campo($d, 'materiaId');
            return $c->eInstrutor($t)
                && campo($d, 'lancadoPor') === $c->uid
                && texto(campo($d, 'alunoId'))
                && texto(campo($d, 'faseId'))
                && in_array($tipo, ['teorica', 'pratica'], true)
                && ($tipo !== 'teorica'
                    || (ehNumero($nota) && $nota >= 0 && $nota <= 10
                        && texto($materia) && mb_strlen($materia) > 0
                        && in_array(campo($d, 'verificacao'), ['VC', 'VE', 'VF'], true)));

        // Corpo docente da turma (com ou sem conta no sistema)
        case 'docentes':
            return $ler ? ($c->leitorGeral($t) || $c->alunoDaTurma($t)) : $c->eCoord();

        // Avaliação do corpo docente: uma resposta por aluno, sem alteração,
        // só enquanto a coordenação mantiver o questionário aberto
        case 'questionarios':
            if ($ler) return $c->eCoord() || $c->eComando() || $c->eOProprioAluno($t, $id);
            return $acao === 'create'
                && $c->eOProprioAluno($t, $id)
                && campo($c->get("turmas/$t"), 'questionarioAberto', false) === true
                && ehMapa(campo($d, 'respostas'));

        // Conferência do enxoval (material individual) por aluno
        case 'enxoval':
            if ($ler) return $c->leitorGeral($t) || $c->eOProprioAluno($t, $id);
            return $c->eOperador($t) && ehMapa(campo($d, 'itens'));

        case 'ocorrencias':
            if ($ler) return $c->leitorGeral($t);
            if ($acao === 'create') return $c->eOperador($t) && campo($d, 'registradoPor') === $c->uid;
            if ($acao === 'update') return $c->eInstrutor($t);
            return $c->eCoord();
    }
    return false;
}
