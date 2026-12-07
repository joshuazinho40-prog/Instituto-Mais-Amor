"""Gera o pacote do app Node.js para a Hostinger (DECISOES D-012).

Uso:  python scripts/package-hostinger.py
Saída: output/hostinger/instituto-mais-amor-node.zip

Inclui apenas o necessário para `npm ci && npm run build && npm start`.
Fica de fora: documentação, testes, migrações, node_modules, dist/server (gerado no build),
pasta private/ (documentos internos) e qualquer arquivo .env. Nenhum segredo vai no pacote:
as variáveis de ambiente são definidas no painel da Hostinger.
"""
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'output', 'hostinger', 'instituto-mais-amor-node.zip')

FILES = ['package.json', 'package-lock.json', 'config.json', 'config.js', 'content.json',
         'intake-options.json', 'video-apresentacao.json', '.openai/hosting.json']
DIRS = ['dist', 'host', 'worker', 'scripts']
SKIP_DIRS = {os.path.join('dist', 'server'), os.path.join('dist', '.openai'), '__pycache__'}
SKIP_PREFIXES = ('test-', 'package-hostinger', 'check.py', 'preview-', 'sqlite-harness')


def skip(rel):
    parts = rel.split(os.sep)
    if any(os.sep.join(parts[:i + 1]) in SKIP_DIRS or parts[i] in SKIP_DIRS for i in range(len(parts))):
        return True
    name = parts[-1]
    if name.startswith('.env') or name.endswith(('.pyc', '.sqlite', '.db')):
        return True
    return parts[0] == 'scripts' and name.startswith(SKIP_PREFIXES)


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    count = 0
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as archive:
        for rel in FILES:
            archive.write(os.path.join(ROOT, rel), rel.replace(os.sep, '/'))
            count += 1
        for top in DIRS:
            for folder, dirs, files in os.walk(os.path.join(ROOT, top)):
                dirs[:] = [d for d in dirs if not skip(os.path.relpath(os.path.join(folder, d), ROOT))]
                for name in files:
                    rel = os.path.relpath(os.path.join(folder, name), ROOT)
                    if not skip(rel):
                        archive.write(os.path.join(ROOT, rel), rel.replace(os.sep, '/'))
                        count += 1
    size = os.path.getsize(OUT) / 1024 / 1024
    print(f'Pacote criado: {OUT} ({count} arquivos, {size:.1f} MB)')


if __name__ == '__main__':
    sys.exit(main())
