const {createHash} = require('node:crypto');
const {join} = require('node:path');
const {identifier, portableSchema, schemaName} = require('./schema.cjs');

function bootstrapMarker(definition) {
  return 'ima:instalacao:' + createHash('sha256').update(JSON.stringify(definition.statements)).digest('hex');
}

function schemaMarkerStatement(definition, state = 'preparado') {
  return "COMMENT ON SCHEMA " + identifier(schemaName) + " IS '" + bootstrapMarker(definition) + ':' + state + "'";
}

function bootstrapSql(definition) {
  return ['BEGIN', ...definition.statements, schemaMarkerStatement(definition), 'COMMIT'].join(';\n') + ';\n';
}

if (require.main === module) {
  process.stdout.write(bootstrapSql(portableSchema(join(__dirname, '..', 'drizzle'))));
}

module.exports = {bootstrapSql, bootstrapMarker, schemaMarkerStatement};
