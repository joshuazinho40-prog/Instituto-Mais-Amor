-- Data em que a equipe conferiu o contato de um destino da rede.
-- Parceiros só podem receber encaminhamento depois de conferidos.
ALTER TABLE crm_unidades ADD COLUMN verificado_em TEXT;
