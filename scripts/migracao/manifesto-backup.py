"""Confere uma cópia local do D1/R2 e prepara inventários sem alterar a origem."""
import argparse
import datetime
import hashlib
import json
import sqlite3
from pathlib import Path


def digest(path):
    value = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(chunk)
    return value.hexdigest()


def inventory(database, objects, schema):
    definition = json.loads(schema.read_text(encoding='utf-8'))['tables']
    connection = sqlite3.connect(database.resolve().as_uri() + '?mode=ro', uri=True)
    connection.row_factory = sqlite3.Row
    tables = {}
    quote = lambda value: '"' + value.replace('"', '""') + '"'
    try:
        connection.execute('PRAGMA query_only=ON')
        connection.execute('BEGIN')
        if connection.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
            raise ValueError('A cópia SQLite não passou na verificação de integridade.')
        actual = {row[0] for row in connection.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
        missing = set(definition) - actual
        extra = actual - set(definition)
        extra = {name for name in extra if not name.startswith(('sqlite_', '_cf_')) and name not in {'d1_migrations', '__drizzle_migrations'}}
        if missing or extra:
            raise ValueError('Esquema incompatível: tabelas ausentes ou novas. Preserve o dump SQL e confira o esquema antes de converter.')
        for name, table in definition.items():
            columns = [row[1] for row in connection.execute('PRAGMA table_info(' + quote(name) + ')')]
            if set(columns) != set(table['columns']):
                raise ValueError('Colunas incompatíveis em ' + name)
            rows = [dict(row) for row in connection.execute('SELECT * FROM ' + quote(name))]
            for row in rows:
                for value in row.values():
                    if isinstance(value, bytes) or isinstance(value, int) and abs(value) > 2**53 - 1:
                        raise ValueError('Valor requer conversão especial sem perda em ' + name + '. O dump original foi preservado.')
            tables[name] = rows
    finally:
        connection.close()
    files = []
    if not objects.is_dir():
        raise ValueError('Pasta de objetos não encontrada.')
    for path in sorted(objects.rglob('*')):
        if path.is_symlink():
            raise ValueError('A cópia contém um link simbólico, que não é um objeto R2.')
        if path.is_file():
            files.append({'key': path.relative_to(objects).as_posix(), 'size': path.stat().st_size, 'sha256': digest(path)})
    by_key = {file['key']: file for file in files}
    required = {}
    for table, key, size in [('projetos_capas', 'chave', 'tamanho'), ('anexos', 'chave', 'tamanho'), ('site_media', 'object_key', 'tamanho')]:
        for row in tables.get(table, []):
            if row[key] in required and required[row[key]] != row[size]:
                raise ValueError('Referências divergentes para um mesmo objeto.')
            required[row[key]] = row[size]
    statute = 'institucional/estatuto-social.pdf'
    if statute in by_key:
        required[statute] = by_key[statute]['size']
    for key, size in required.items():
        if key not in by_key or by_key[key]['size'] != size:
            raise ValueError('Falta um arquivo referenciado ou o tamanho diverge: ' + key)
    created = datetime.datetime.now(datetime.timezone.utc).isoformat()
    migration = {'version': 1, 'created_at': created, 'tables': tables,
                 'files': [by_key[key] for key in sorted(required)]}
    complete = {'created_at': created, 'table_counts': {name: len(rows) for name, rows in tables.items()},
                'object_count': len(files), 'total_bytes': sum(file['size'] for file in files),
                'files': files, 'unreferenced_keys': sorted(set(by_key) - set(required)),
                'scope': 'Inventário de todos os arquivos locais; compare-o com a listagem paginada do R2 para provar completude.'}
    return migration, complete


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--database', required=True, type=Path)
    parser.add_argument('--objects', required=True, type=Path)
    parser.add_argument('--schema', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path, help='Pasta NOVA fora do repositório')
    args = parser.parse_args()
    if args.output.exists():
        raise ValueError('O destino já existe. Escolha uma pasta nova para preservar cópias anteriores.')
    migration, complete = inventory(args.database, args.objects, args.schema)
    args.output.mkdir(parents=True, mode=0o700)
    for name, payload in [('inventario.json', migration), ('inventario-r2-completo.json', complete)]:
        path = args.output / name
        with path.open('x', encoding='utf-8') as stream:
            path.chmod(0o600)
            json.dump(payload, stream, ensure_ascii=False, indent=2, allow_nan=False)
            stream.write('\n')
    print(str(len(migration['tables'])) + ' tabelas, ' + str(sum(complete['table_counts'].values())) + ' registros e ' + str(complete['object_count']) + ' arquivos locais inventariados.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, sqlite3.Error, KeyError) as error:
        raise SystemExit(str(error))
