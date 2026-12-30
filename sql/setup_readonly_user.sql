-- ============================================================================
-- Soft Line Sistemas · Lia (Enterprise ERP IA)
-- Script padrão para criar usuário SQL Server ESTRITAMENTE SOMENTE LEITURA
-- Execute no banco do cliente (NÃO use login db_owner em produção).
-- Troque <NOME_DO_BANCO> e <SENHA_FORTE> antes de executar.
-- ============================================================================

USE [master];
GO

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'lia_leitura')
BEGIN
    CREATE LOGIN [lia_leitura]
        WITH PASSWORD = N'<SENHA_FORTE>',
             CHECK_POLICY = ON,
             CHECK_EXPIRATION = OFF;
END
GO

USE [<NOME_DO_BANCO>];
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'lia_leitura')
BEGIN
    CREATE USER [lia_leitura] FOR LOGIN [lia_leitura];
END
GO

-- Permite apenas leitura (SELECT)
ALTER ROLE [db_datareader] ADD MEMBER [lia_leitura];
GO

-- Bloqueia explicitamente qualquer escrita ou execução
DENY INSERT, UPDATE, DELETE, ALTER, EXECUTE, CREATE TABLE, CONTROL ON DATABASE::[<NOME_DO_BANCO>] TO [lia_leitura];
GO

-- Bloqueia explicitamente tabelas sensíveis de credenciais, certificados e logs
IF OBJECT_ID('dbo.Senha', 'U') IS NOT NULL            DENY SELECT ON dbo.Senha TO [lia_leitura];
IF OBJECT_ID('dbo.Autenticacao', 'U') IS NOT NULL     DENY SELECT ON dbo.Autenticacao TO [lia_leitura];
IF OBJECT_ID('dbo.RecuperacaoSenha', 'U') IS NOT NULL DENY SELECT ON dbo.RecuperacaoSenha TO [lia_leitura];
IF OBJECT_ID('dbo.UsuarioNT', 'U') IS NOT NULL        DENY SELECT ON dbo.UsuarioNT TO [lia_leitura];
IF OBJECT_ID('dbo.Cert', 'U') IS NOT NULL             DENY SELECT ON dbo.Cert TO [lia_leitura];
IF OBJECT_ID('dbo.TabelaDeLog', 'U') IS NOT NULL      DENY SELECT ON dbo.TabelaDeLog TO [lia_leitura];
IF OBJECT_ID('dbo.Log', 'U') IS NOT NULL              DENY SELECT ON dbo.Log TO [lia_leitura];
IF OBJECT_ID('dbo.Conexao', 'U') IS NOT NULL          DENY SELECT ON dbo.Conexao TO [lia_leitura];
GO

-- Teste rápido: deve retornar db_datareader e 0 permissões de escrita
EXECUTE AS USER = 'lia_leitura';
SELECT DB_NAME() AS banco, permission_name
FROM fn_my_permissions(NULL, 'DATABASE')
WHERE permission_name IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CONTROL');
REVERT;
GO
