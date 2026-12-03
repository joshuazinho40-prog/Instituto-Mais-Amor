const {createHash} = require('node:crypto');
const {createReadStream} = require('node:fs');
const {readFile, stat} = require('node:fs/promises');
const {join, resolve, sep} = require('node:path');
const {identifier, schemaName} = require('./schema.cjs');
const {bootstrapMarker, schemaMarkerStatement} = require('./bootstrap.cjs');
const {poolFor} = require('./database.cjs');
const {privateBucket} = require('./storage.cjs');

const version = 1;

function importOrder(tables) {
  const ordered = [];
  const visiting = new Set();
  function visit(table) {
    if (ordered.includes(table)) return;
    if (visiting.has(table)) throw new Error('Referência circular no esquema.');
    visiting.add(table);
    for (const dependency of tables[table].foreignKeys) {
      if (dependency !== table) visit(dependency);
    }
    visiting.delete(table);
    ordered.push(table);
  }
  for (const table of Object.keys(tables)) visit(table);
  return ordered;
}

function validateSnapshot(snapshot, tables) {
  if (snapshot.version !== version || !snapshot.tables || !snapshot.files || Array.isArray(snapshot.tables)) {
    throw new Error('Formato de exportação inválido.');
  }
  const names = Object.keys(tables);
  if (Object.keys(snapshot.tables).length !== names.length) throw new Error('A exportação deve incluir todas as tabelas.');
  for (const name of names) {
    const rows = snapshot.tables[name];
    if (!Array.isArray(rows)) throw new Error('Tabela ausente na exportação: ' + name);
    for (const row of rows) {
      if (Object.keys(row).length !== tables[name].columns.length || tables[name].columns.some(column => !Object.hasOwn(row, column))) {
        throw new Error('Colunas incompatíveis na tabela ' + name + '.');
      }
    }
  }
  const objects = [
    ...snapshot.tables.projetos_capas.map(row => ({key: row.chave, size: row.tamanho, type: row.tipo})),
    ...snapshot.tables.anexos.map(row => ({key: row.chave, size: row.tamanho, type: row.mime})),
    ...snapshot.tables.site_media.map(row => ({key: row.object_key, size: row.tamanho, type: row.mime})),
  ];
  const statute = Array.isArray(snapshot.files) && snapshot.files.find(file => file.key === 'institucional/estatuto-social.pdf');
  if (statute) objects.push({key: statute.key, size: statute.size, type: 'application/pdf'});
  if (!Array.isArray(snapshot.files) || new Set(snapshot.files.map(item => item.key)).size !== snapshot.files.length ||
      objects.some(object => !snapshot.files.some(item => item.key === object.key && item.size === object.size))) {
    throw new Error('Faltam arquivos referenciados no inventário.');
  }
  return objects;
}

async function importRows(client, snapshot, definition, role) {
  if (!/^[a-z][a-z0-9_]{0,50}$/.test(role) || ['postgres', 'anon', 'authenticated', 'service_role', 'public'].includes(role)) {
    throw new Error('Defina uma conta de banco exclusiva para a aplicação.');
  }
  validateSnapshot(snapshot, definition.tables);
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('instituto_importacao_hostinger'))");
    if (await verifyTarget(client, definition)) {
      const tables = definition.protectedTables.map(table => identifier(schemaName) + '.' + identifier(table));
      await client.query('LOCK TABLE ' + tables.join(', ') + ' IN SHARE ROW EXCLUSIVE MODE');
      for (const table of tables) {
        const [{ocupada}] = (await client.query('SELECT EXISTS(SELECT 1 FROM ' + table + ') AS ocupada')).rows;
        if (ocupada) throw new Error('O esquema preparado já contém registros. A importação foi interrompida.');
      }
      await client.query('SET LOCAL search_path = ' + identifier(schemaName));
    } else {
      for (const sql of definition.statements) await client.query(sql);
    }
    for (const name of importOrder(definition.tables)) {
      const {columns} = definition.tables[name];
      const rows = snapshot.tables[name];
      const sql = 'INSERT INTO ' + identifier(name) + '(' + columns.map(identifier).join(',') +
        ') VALUES (' + columns.map((_, index) => '$' + (index + 1)).join(',') + ')';
      for (const row of rows) {
        const values = columns.map(column => name === 'equipe_acessos' && column === 'conta_id' ? null : row[column]);
        await client.query(sql, values);
      }
      const [{total}] = (await client.query('SELECT count(*) AS total FROM ' + identifier(name))).rows;
      if (Number(total) !== rows.length) throw new Error('Contagem divergente na tabela ' + name + '.');
    }
    const roleName = identifier(role);
    await client.query('GRANT USAGE ON SCHEMA ' + schemaName + ' TO ' + roleName);
    await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ' + schemaName + ' TO ' + roleName);
    for (const table of definition.protectedTables) {
      await client.query('CREATE POLICY hostinger_application ON ' + identifier(table) + ' FOR ALL TO ' +
        roleName + ' USING (true) WITH CHECK (true)');
    }
    const [{name}] = (await client.query('SELECT current_database() AS name')).rows;
    await client.query('ALTER ROLE ' + roleName + ' IN DATABASE ' + identifier(name) + ' SET search_path TO ' + schemaName);
    await client.query(schemaMarkerStatement(definition, 'importado'));
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function verifyTarget(client, definition) {
  const {rows} = await client.query(
    "SELECT obj_description(oid, 'pg_namespace') AS marker FROM pg_namespace WHERE nspname = $1",
    [schemaName]
  );
  if (!rows.length) return false;
  if (rows[0].marker !== bootstrapMarker(definition) + ':preparado') {
    throw new Error('O destino não contém uma instalação vazia compatível com esta versão.');
  }
  return true;
}

async function digestOf(stream) {
  const digest = createHash('sha256');
  for await (const chunk of stream) digest.update(chunk);
  return digest.digest('hex');
}

async function verifyLocalFiles(root, snapshot, objects) {
  const files = [];
  for (const file of snapshot.files) {
    const expected = objects.find(object => object.key === file.key);
    if (!expected || !/^[a-zA-Z0-9_/-]+\.[a-zA-Z0-9]+$/.test(file.key) ||
        file.key.split('/').some(segment => !segment) || !/^[a-f0-9]{64}$/.test(file.sha256)) {
      throw new Error('Inventário contém um arquivo incompatível.');
    }
    const path = resolve(root, file.key);
    if (!path.startsWith(resolve(root) + sep) || (await stat(path)).size !== expected.size) {
      throw new Error('Arquivo ausente ou incompleto.');
    }
    if (await digestOf(createReadStream(path)) !== file.sha256) throw new Error('Arquivo divergente da exportação.');
    files.push({...expected, path, sha256: file.sha256});
  }
  return files;
}

async function verifyUpload(bucket, files) {
  for (const file of files) {
    const old = await bucket.get(file.key);
    if (!old) {
      const bytes = await readFile(file.path);
      if (createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error('Arquivo alterado durante a importação.');
      await bucket.put(file.key, bytes, {httpMetadata: {contentType: file.type, contentLength: bytes.length}});
    }
    const uploaded = old || await bucket.get(file.key);
    if (!uploaded?.body) throw new Error('O arquivo enviado está indisponível.');
    if (await digestOf(uploaded.body) !== file.sha256) throw new Error('Arquivo divergente no armazenamento de destino.');
  }
}

async function main() {
  const [snapshotPath, filesDirectory, mode] = process.argv.slice(2);
  if (!snapshotPath || !filesDirectory || (mode !== undefined && mode !== '--conferir')) {
    throw new Error('Informe o manifesto, a pasta de arquivos e, se quiser apenas conferir a cópia, --conferir.');
  }
  const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
  const definition = JSON.parse(await readFile(join(__dirname, '../hostinger-dist/hostinger/schema.json'), 'utf8'));
  const objects = validateSnapshot(snapshot, definition.tables);
  const files = await verifyLocalFiles(filesDirectory, snapshot, objects);
  if (mode === '--conferir') {
    const total = Object.values(snapshot.tables).reduce((count, rows) => count + rows.length, 0);
    console.log(Object.keys(snapshot.tables).length + ' tabelas, ' + total + ' registros e ' + files.length + ' arquivos conferidos localmente.');
    return;
  }
  const needed = ['IMA_DB_ROLE', 'MIGRATION_DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_STORAGE_SECRET_KEY', 'SUPABASE_STORAGE_BUCKET'];
  for (const variable of needed) if (!process.env[variable]) throw new Error('Variável obrigatória: ' + variable);
  const bucket = privateBucket({
    supabaseUrl: process.env.SUPABASE_URL, secretKey: process.env.SUPABASE_STORAGE_SECRET_KEY, bucket: process.env.SUPABASE_STORAGE_BUCKET,
  });
  const connection = new URL(process.env.MIGRATION_DATABASE_URL);
  for (const setting of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) connection.searchParams.delete(setting);
  const ca = process.env.DATABASE_CA_BASE64 && Buffer.from(process.env.DATABASE_CA_BASE64, 'base64').toString('utf8');
  const pool = poolFor(connection.href, {rejectUnauthorized: true, ...(ca ? {ca} : {})});
  let client;
  try {
    client = await pool.connect();
    await verifyTarget(client, definition);
    await verifyUpload(bucket, files);
    await importRows(client, snapshot, definition, process.env.IMA_DB_ROLE);
    console.log(Object.keys(definition.tables).length + ' tabelas conferidas e ' + objects.length + ' arquivos verificados.');
  } finally {
    client?.release();
    await pool.end();
  }
}

if (require.main === module) main().catch(error => {
  console.error(error.code ? 'Falha na importação. Código ' + error.code + '.' : error.message);
  process.exitCode = 1;
});

module.exports = {importRows, validateSnapshot};
