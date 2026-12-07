-- Libera um novo cadastro do aplicativo autenticador para UMA conta.
-- Só rode com autorização do administrador. Troque o e-mail abaixo.
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'EMAIL_DA_CONTA_AQUI');
