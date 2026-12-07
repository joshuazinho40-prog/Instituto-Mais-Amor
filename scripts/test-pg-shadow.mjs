// Roda as suítes de teste com espelhamento em PostgreSQL (IMA_PG_SHADOW=1), uma por vez.
// Cada suíte continua usando o SQLite como referência; as diferenças do Postgres ficam em
// output/pg-shadow/<suite>.json. Etapa 3.1 da migração. Não acessa o Supabase.
import {spawnSync} from 'node:child_process';

const suites = ['worker', 'media', 'operations', 'crm', 'project-updates', 'intake', 'team-access', 'impact'];
const env = {...process.env, IMA_PG_SHADOW: '1'};
let failed = false;
for (const suite of suites) {
  spawnSync(process.execPath, ['scripts/build-worker.mjs', '--test'], {stdio: 'ignore'});
  const run = spawnSync(process.execPath, [`scripts/test-${suite}.mjs`], {env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  const summary = (run.stdout || '').split('\n').find(line => line.startsWith('PG-SHADOW')) || `PG-SHADOW test-${suite}: sem resumo`;
  console.log((run.status === 0 ? 'ok   ' : 'FALHA ') + summary);
  if (run.status !== 0) { failed = true; console.log((run.stderr || '').split('\n').slice(0, 8).join('\n')); }
}
process.exitCode = failed ? 1 : 0;
