const {existsSync} = require('node:fs');
const {join} = require('node:path');
const {createApp} = require('./hostinger/app.cjs');
const {database, poolFor} = require('./hostinger/database.cjs');
const {privateBucket} = require('./hostinger/storage.cjs');
const {newRequestNotifier} = require('./hostinger/notify.cjs');

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Configure a variável ' + name + ' antes de iniciar.');
  return value;
}

function httpsOrigin(name) {
  const url = new URL(required(name));
  if (url.protocol !== 'https:' || url.href !== url.origin + '/') throw new Error('Origem HTTPS inválida em ' + name + '.');
  return url.origin;
}

const origin = httpsOrigin('IMA_PUBLIC_ORIGIN');
const supabaseUrl = httpsOrigin('SUPABASE_URL');
const ownerEmail = required('IMA_ADMIN_EMAIL').toLowerCase();
const ownerId = required('IMA_ADMIN_USER_ID');
const secretKey = required('SUPABASE_STORAGE_SECRET_KEY');
const bucket = required('SUPABASE_STORAGE_BUCKET');
const connection = new URL(required('DATABASE_URL'));
for (const setting of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) connection.searchParams.delete(setting);
const ca = process.env.DATABASE_CA_BASE64 && Buffer.from(process.env.DATABASE_CA_BASE64, 'base64').toString('utf8');
const pool = poolFor(connection.href, {rejectUnauthorized: true, ...(ca ? {ca} : {})});
pool.on('error', () => console.error('Conexão ociosa com o banco interrompida.'));
const cpfKey = required('VOLUNTEER_CPF_KEY');
if (Buffer.from(cpfKey, 'base64').length !== 32) throw new Error('Chave de CPF inválida.');

const bundlePath = join(__dirname, 'hostinger', 'site.mjs');
const worker = require(existsSync(bundlePath) ? bundlePath : join(__dirname, 'hostinger-dist', 'hostinger', 'site.mjs')).default;
const app = createApp({
  worker, origin, canonicalRedirect: process.env.IMA_REDIRECT_TO_ORIGIN === '1',
  auth: {supabaseUrl, publishableKey: required('SUPABASE_PUBLISHABLE_KEY'), ownerEmail, ownerId},
  env: {
    DB: database(pool), BUCKET: privateBucket({supabaseUrl, secretKey, bucket}), VOLUNTEER_CPF_KEY: cpfKey,
    LOGIN_PATH: '/entrar', NORMALIZED_DATA: true,
    NOTIFY_NEW_REQUEST: newRequestNotifier(process.env, {origin}),
    VIDEO_MAX_BYTES: Number(process.env.IMA_VIDEO_MAX_BYTES || 50 * 1024 * 1024),
  },
});
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '0.0.0.0', () => {
  console.log('Instituto Mais Amor disponível na porta ' + server.address().port);
});
