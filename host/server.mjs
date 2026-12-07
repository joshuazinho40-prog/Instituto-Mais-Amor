// Ponto de entrada do servidor Node (Hostinger). Execução: `node host/server.mjs`
// depois de `npm run build`. Toda configuração vem de variáveis de ambiente definidas
// no painel da hospedagem; nenhuma senha ou chave fica no código (ver docs/DEPLOY.md).
//
// Obrigatórias:
//   SITE_ORIGIN               origem pública oficial, ex.: https://exemplo.org.br
//   DATABASE_URL              conexão do usuário do servidor (pooler do Supabase, modo sessão)
//   SUPABASE_URL              https://<ref>.supabase.co
//   SUPABASE_PUBLISHABLE_KEY  chave publicável (sb_publishable_...)
//   SUPABASE_SECRET_KEY       chave secreta (sb_secret_...), só para o Storage
//   VOLUNTEER_CPF_KEY         mesma chave usada hoje para cifrar CPFs de voluntários
// Opcionais:
//   PORT (padrão 3000), STORAGE_BUCKET (padrão instituto-arquivos), DATABASE_CA_FILE

import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createD1Database} from '../worker/d1-postgres.js';
import {createPgExecutor, createPgPool} from './pg-executor.mjs';
import {createSupabaseBucket} from './supabase-storage.mjs';
import {createSupabaseAuth} from './supabase-auth.mjs';
import {createApp, toWebRequest, sendWebResponse} from './app.mjs';

// Chaves, URLs e senhas nunca têm espaços: remove espaços e quebras de linha que entram
// por engano ao copiar e colar no painel da Hostinger (ex.: chave exibida em duas partes).
for (const name of ['SITE_ORIGIN', 'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'VOLUNTEER_CPF_KEY']) {
  if (process.env[name]) process.env[name] = process.env[name].replace(/\s+/g, '');
}

const required = ['SITE_ORIGIN', 'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'VOLUNTEER_CPF_KEY'];
const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error('Configuração incompleta. Faltam as variáveis: ' + missing.join(', '));
  process.exit(1);
}
const siteOrigin = new URL(process.env.SITE_ORIGIN).origin;
if (!siteOrigin.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(siteOrigin)) {
  console.error('SITE_ORIGIN precisa usar https://.');
  process.exit(1);
}

const {default: worker} = await import('../dist/server/index.js');
const pool = createPgPool(process.env.DATABASE_URL, {ca: process.env.DATABASE_CA_FILE ? readFileSync(process.env.DATABASE_CA_FILE, 'utf8') : undefined});
const env = {
  DB: createD1Database(createPgExecutor(pool)),
  BUCKET: createSupabaseBucket({url: process.env.SUPABASE_URL, secretKey: process.env.SUPABASE_SECRET_KEY, bucket: process.env.STORAGE_BUCKET || 'instituto-arquivos'}),
  VOLUNTEER_CPF_KEY: process.env.VOLUNTEER_CPF_KEY,
};
const auth = createSupabaseAuth({url: process.env.SUPABASE_URL, publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY, secure: siteOrigin.startsWith('https://')});
const app = createApp({worker, env, auth, siteOrigin});

const server = http.createServer(async (req, res) => {
  try {
    await sendWebResponse(await app(toWebRequest(req, siteOrigin)), res);
  } catch (error) {
    console.error('Falha ao responder:', error?.message || error);
    if (!res.headersSent) res.writeHead(500, {'Content-Type': 'text/plain; charset=utf-8'});
    res.end('Erro interno.');
  }
});
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`Instituto Mais Amor: servidor ouvindo na porta ${port} (${siteOrigin}).`));
const stop = () => server.close(() => pool.end().finally(() => process.exit(0)));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
