<?php
// Configuração da API no ambiente de desenvolvimento (Docker). Montada em
// api/config.php dentro do container; não vai para o pacote da Hostinger.
return [
    'dsn' => 'mysql:host=mysql;dbname=cmaut;charset=utf8mb4',
    'usuario' => 'cmaut',
    'senha' => 'cmaut-dev',
];
