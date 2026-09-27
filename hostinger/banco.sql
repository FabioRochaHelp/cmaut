-- =====================================================================
-- Sistema do Curso de Mergulho Autônomo – 14º GB
-- Criação do banco (MySQL 5.7+ / MariaDB 10.3+)
--
-- Como usar na Hostinger: hPanel → Bancos de dados → phpMyAdmin → selecione
-- o banco criado → aba "Importar" → escolha este arquivo → Executar.
--
-- Acesso inicial (troca de senha obrigatória no primeiro login):
--   e-mail: coordenacao@cmaut.local
--   senha:  password
-- =====================================================================

SET NAMES utf8mb4;

-- Registros do sistema. Cada linha é um documento JSON identificado pelo
-- caminho (ex.: turmas/{turma}/alunos/{aluno}); "colecao" é o caminho sem o id.
CREATE TABLE IF NOT EXISTS documentos (
  caminho       VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  colecao       VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id            VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  dados         LONGTEXT NOT NULL,
  atualizado_em BIGINT NOT NULL COMMENT 'epoch em milissegundos',
  PRIMARY KEY (caminho),
  KEY idx_documentos_colecao (colecao)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Credenciais de acesso (o perfil fica em documentos: usuarios/{uid})
CREATE TABLE IF NOT EXISTS contas (
  uid               VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email             VARCHAR(190) NOT NULL,
  senha_hash        VARCHAR(255) NOT NULL,
  deve_trocar_senha TINYINT(1) NOT NULL DEFAULT 1,
  criado_em         BIGINT NOT NULL COMMENT 'epoch em segundos',
  atualizado_em     BIGINT NOT NULL COMMENT 'epoch em segundos',
  PRIMARY KEY (uid),
  UNIQUE KEY uq_contas_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sessões de login (o cookie guarda o token; aqui fica só o hash)
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  uid        VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expira_em  BIGINT NOT NULL COMMENT 'epoch em segundos',
  criado_em  BIGINT NOT NULL COMMENT 'epoch em segundos',
  PRIMARY KEY (token_hash),
  KEY idx_sessoes_uid (uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tentativas de login com senha errada (bloqueio temporário contra força bruta)
CREATE TABLE IF NOT EXISTS tentativas_login (
  id    BIGINT NOT NULL AUTO_INCREMENT,
  email VARCHAR(190) NOT NULL,
  ip    VARCHAR(45) NOT NULL,
  em    BIGINT NOT NULL COMMENT 'epoch em segundos',
  PRIMARY KEY (id),
  KEY idx_tentativas_email (email, em),
  KEY idx_tentativas_ip (ip, em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Usuário inicial da coordenação (senha "password", troca obrigatória)
-- ---------------------------------------------------------------------
INSERT INTO contas (uid, email, senha_hash, deve_trocar_senha, criado_em, atualizado_em)
VALUES ('coordenacao0inicial00000001', 'coordenacao@cmaut.local',
        '$2y$12$NR704w6DJPLZIrDajHyfNOcs/FAxOjIVLikWfTHbAwQGcA3r1p0Rq', 1,
        UNIX_TIMESTAMP(), UNIX_TIMESTAMP())
ON DUPLICATE KEY UPDATE uid = uid;

INSERT INTO documentos (caminho, colecao, id, dados, atualizado_em)
VALUES ('usuarios/coordenacao0inicial00000001', 'usuarios', 'coordenacao0inicial00000001',
        '{"nome":"Coordenação do curso","email":"coordenacao@cmaut.local","role":"coordenador","ativo":true,"turmas":[],"turmaId":null,"alunoId":null}',
        UNIX_TIMESTAMP() * 1000)
ON DUPLICATE KEY UPDATE caminho = caminho;
