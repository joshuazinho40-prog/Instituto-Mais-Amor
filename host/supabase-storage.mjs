// Adaptador que oferece a interface do Cloudflare R2 (env.BUCKET) sobre o Supabase Storage.
// Usado pelo servidor Node (DECISOES D-012). O bucket é PRIVADO: todo arquivo passa pelo
// servidor, que já decide o que é público (fotos publicadas, vídeo da chamada) e o que é restrito.
//
// O código do servidor usa apenas: put(key, body, {httpMetadata:{contentType}}) → {size},
// get(key, {range:{offset,length}}?) → {body} | null, head(key) → {} | null e delete(key).
// A chave secreta (SUPABASE_SECRET_KEY) fica só no servidor, em variável de ambiente.

const encodeKey = key => String(key).split('/').map(encodeURIComponent).join('/');

export function createSupabaseBucket({url, secretKey, bucket, fetchImpl = fetch}) {
  if (!url || !secretKey || !bucket) throw new Error('Storage: url, chave secreta e bucket são obrigatórios.');
  const base = url.replace(/\/+$/, '') + '/storage/v1/object';
  const auth = {Authorization: 'Bearer ' + secretKey, apikey: secretKey};
  const objectUrl = key => `${base}/${encodeURIComponent(bucket)}/${encodeKey(key)}`;
  const fail = async (action, response) => {
    let detail = '';
    try { detail = (await response.text()).slice(0, 200); } catch { /* sem corpo */ }
    throw new Error(`Storage ${action} falhou (${response.status}) ${detail}`);
  };

  return {
    async put(key, body, options = {}) {
      // Lê o corpo inteiro para conhecer o tamanho exato (o servidor confere envios incompletos).
      const bytes = new Uint8Array(await new Response(body).arrayBuffer());
      const response = await fetchImpl(objectUrl(key), {
        method: 'POST',
        headers: {...auth, 'Content-Type': options.httpMetadata?.contentType || 'application/octet-stream', 'x-upsert': 'true', 'Cache-Control': 'no-cache'},
        body: bytes,
      });
      if (!response.ok) await fail('put', response);
      return {key, size: bytes.byteLength};
    },
    async get(key, options = {}) {
      const headers = {...auth};
      const range = options.range;
      if (range && Number.isInteger(range.offset)) {
        headers.Range = Number.isInteger(range.length) ? `bytes=${range.offset}-${range.offset + range.length - 1}` : `bytes=${range.offset}-`;
      }
      const response = await fetchImpl(`${base}/authenticated/${encodeURIComponent(bucket)}/${encodeKey(key)}`, {headers});
      if (response.status === 400 || response.status === 404) { await response.body?.cancel(); return null; }
      if (!response.ok && response.status !== 206) await fail('get', response);
      return {
        key,
        body: response.body,
        size: Number(response.headers.get('content-length') || 0),
        httpMetadata: {contentType: response.headers.get('content-type') || undefined},
      };
    },
    async head(key) {
      const response = await fetchImpl(`${base}/info/${encodeURIComponent(bucket)}/${encodeKey(key)}`, {headers: auth});
      if (response.status === 400 || response.status === 404) { await response.body?.cancel(); return null; }
      if (!response.ok) await fail('head', response);
      const info = await response.json().catch(() => ({}));
      return {key, size: Number(info.size ?? info.metadata?.size ?? 0), httpMetadata: {contentType: info.content_type ?? info.metadata?.mimetype}};
    },
    async delete(key) {
      const response = await fetchImpl(`${base}/${encodeURIComponent(bucket)}`, {
        method: 'DELETE',
        headers: {...auth, 'Content-Type': 'application/json'},
        body: JSON.stringify({prefixes: [String(key)]}),
      });
      if (!response.ok && response.status !== 404) await fail('delete', response);
    },
  };
}
