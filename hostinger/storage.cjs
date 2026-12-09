function privateBucket({supabaseUrl, secretKey, bucket, request = fetch}) {
  async function open(method, key, options = {}) {
    const segments = key.split('/');
    if (segments.some(segment => !segment || segment === '.' || segment === '..')) {
      throw new Error('Caminho de arquivo inválido.');
    }
    const object = '/storage/v1/object/' + (['GET', 'HEAD'].includes(method) ? 'authenticated/' : '')
      + [bucket, ...segments].map(encodeURIComponent).join('/');
    const response = await request(new URL(object, supabaseUrl), {
      method, body: options.body, duplex: options.body instanceof ReadableStream ? 'half' : undefined,
      headers: {...options.headers, apikey: secretKey},
      redirect: 'error', signal: AbortSignal.timeout(180_000),
    });
    if (response.ok) return response;
    if (method !== 'POST' && [400, 404].includes(response.status)) {
      const code = response.headers.get('x-error-code');
      const payload = response.status === 400 && method !== 'HEAD' ? await response.json().catch(() => null) : null;
      // HEAD has no body: Supabase answers a missing object with 400 and nothing else to tell it apart.
      if (response.status === 404 || method === 'HEAD' || code === 'NoSuchKey' || String(payload?.statusCode) === '404') {
        if (!response.bodyUsed) await response.body?.cancel();
        return null;
      }
    }
    if (!response.bodyUsed) await response.body?.cancel();
    throw new Error('Armazenamento indisponível (' + response.status + ').');
  }

  return {
    async put(key, body, {httpMetadata} = {}) {
      const headers = {'Content-Type': httpMetadata?.contentType || 'application/octet-stream'};
      if (httpMetadata?.contentLength) headers['Content-Length'] = String(httpMetadata.contentLength);
      const response = await open('POST', key, {body, headers});
      await response.body?.cancel();
      return {size: (await this.head(key))?.size};
    },
    async get(key, {range} = {}) {
      const headers = range ? {Range: 'bytes=' + range.offset + '-' + (range.offset + range.length - 1)} : {};
      const response = await open('GET', key, {headers});
      if (!response) return null;
      if (range && response.status !== 206) {
        await response.body?.cancel();
        throw new Error('O armazenamento não retornou o intervalo solicitado.');
      }
      return {body: response.body};
    },
    async head(key) {
      const response = await open('HEAD', key);
      return response ? {size: Number(response.headers.get('content-length'))} : null;
    },
    async delete(key) {
      const response = await open('DELETE', key);
      await response?.body?.cancel();
    },
  };
}

module.exports = {privateBucket};
