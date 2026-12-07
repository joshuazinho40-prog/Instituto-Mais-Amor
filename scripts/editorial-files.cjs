const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join, resolve, sep} = require('node:path');

function editorialFiles(catalog) {
  return [
    ...catalog.midias.map(media => ({key: media.chave, size: media.tamanho, sha256: media.sha256})),
    ...(catalog.video ? [{key: catalog.video.object_key, size: catalog.video.tamanho, sha256: catalog.video.sha256,
      ...(catalog.video.partes ? {parts: catalog.video.partes} : {})}] : []),
  ];
}

function readEditorialFile(file, root = join(__dirname, '../referencias/editorial/objetos')) {
  const path = resolve(root, file.key);
  if (!path.startsWith(resolve(root) + sep)) throw new Error('Caminho de mídia editorial inválido.');
  // Partes mantêm o MP4 original íntegro dentro do limite de envio do conector.
  const bytes = file.parts ? Buffer.concat(file.parts.map(part => readEditorialFile(part, root))) : readFileSync(path);
  if (bytes.length !== file.size || createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
    throw new Error('Mídia editorial incompleta ou alterada: ' + file.key);
  }
  return bytes;
}

module.exports = {editorialFiles, readEditorialFile};
