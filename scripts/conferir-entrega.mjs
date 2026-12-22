// Confere o que só o Git e o GitHub sabem: relatórios intocados, estado final e sobreposição dos PRs da wave paralela.
// Uso: node scripts/conferir-entrega.mjs (exige git e gh autenticado)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const rodar = (comando, ...args) => execFileSync(comando, args, { encoding: 'utf8' }).trim();
const { features } = JSON.parse(readFileSync('estado.json', 'utf8'));
let falhas = 0;
function conferir(descricao, ok) {
  if (!ok) falhas++;
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${descricao}`);
}

for (const f of features) {
  conferir(`${f.id} concluída`, f.status === 'concluida');
  const relatorios = readdirSync(`${f.pasta}/avaliacoes`).filter((a) => a.endsWith('.md'));
  for (const nome of relatorios) {
    const caminho = `${f.pasta}/avaliacoes/${nome}`;
    const commits = rodar('git', 'log', '--format=%h', '--', caminho).split('\n').filter(Boolean);
    conferir(`${nome} de ${f.id} em um único commit`, commits.length === 1);
    const avaliado = nome.match(/-([0-9a-f]{7})\.md$/)?.[1] ?? 'inexistente';
    let naMain = true;
    try {
      rodar('git', 'merge-base', '--is-ancestor', avaliado, 'HEAD');
    } catch {
      naMain = false;
    }
    conferir(`commit avaliado ${avaliado} está no histórico`, naMain);
  }
}

const paralela = features.filter((f) => f.wave === 4);
const prs = paralela.map((f) => {
  const { state, commits } = JSON.parse(rodar('gh', 'pr', 'view', f.pr, '--json', 'state,commits'));
  const datas = commits.map((c) => Date.parse(c.committedDate));
  return { id: f.id, state, primeiro: Math.min(...datas), ultimo: Math.max(...datas) };
});
for (const a of prs) {
  conferir(`PR de ${a.id} mergeado`, a.state === 'MERGED');
  for (const b of prs)
    if (a !== b) conferir(`primeiro commit de ${a.id} antes do último de ${b.id}`, a.primeiro < b.ultimo);
}

console.log(falhas ? `\n${falhas} falha(s)` : '\nentrega conferida');
process.exit(falhas ? 1 : 0);
