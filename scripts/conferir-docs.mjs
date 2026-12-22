// Rastreabilidade: PRD x contratos x estado.json. Roda nos gates.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const erros = [];
const prd = readFileSync('docs/PRD.md', 'utf8');
const estado = JSON.parse(readFileSync('estado.json', 'utf8'));
const linhas = prd.split('\n');

const features = estado.features.map((f) => f.id);
if (features.length < 5) erros.push('PRD precisa de pelo menos 5 features');

const criterios = linhas.map((l) => l.match(/^- \*\*((?:F\d\d-CA|X-F\d\d-F\d\d)-\d\d)\*\*/)?.[1]).filter(Boolean);
if (new Set(criterios).size !== criterios.length) erros.push('critério repetido no PRD');
const textoCriterios = linhas.filter((l) => /^- \*\*(F\d\d-CA|X-)/.test(l)).join('\n');

for (let i = 1; i <= 13; i++) {
  const regra = `R${String(i).padStart(2, '0')}`;
  if (!textoCriterios.includes(regra)) erros.push(`${regra} não é citada em nenhum critério`);
}

const arestas = [...prd.matchAll(/^\s*(F\d\d) --> (F\d\d)$/gm)].map((m) => [m[1], m[2]]);
const wave = Object.fromEntries(estado.features.map((f) => [f.id, f.wave]));
if (!arestas.length) erros.push('grafo sem dependências');
for (const [de, para] of arestas) {
  if (!criterios.some((c) => c.startsWith(`X-${de}-${para}-`)))
    erros.push(`${de} -> ${para} sem critério cross-feature`);
  if (!(wave[de] < wave[para])) erros.push(`${de} -> ${para} contraria as waves`);
}

const mapeados = new Set();
for (const f of estado.features) {
  for (const doc of ['spec', 'plano', 'contrato']) {
    if (!existsSync(`${f.pasta}/${doc}.md`)) erros.push(`${f.id} sem ${doc}.md`);
  }
  const contrato = readFileSync(`${f.pasta}/contrato.md`, 'utf8');
  const itens = new Set([...contrato.matchAll(/^\| (F\d\d-CT-\d\d) \|/gm)].map((m) => m[1]));
  const usados = new Set();
  const locais = new Set();
  for (const [, criterio, lista] of contrato.matchAll(/^\| ((?:F\d\d-CA|X-F\d\d-F\d\d)-\d\d) \| (.+) \|$/gm)) {
    if (!criterios.includes(criterio)) erros.push(`${f.id}: ${criterio} não existe no PRD`);
    locais.add(criterio);
    mapeados.add(criterio);
    for (const item of lista.split(', ')) {
      usados.add(item);
      if (!itens.has(item)) erros.push(`${f.id}: ${criterio} aponta para ${item}, que não existe`);
    }
  }
  for (const c of criterios.filter((c) => c.startsWith(`${f.id}-CA`))) {
    if (!locais.has(c)) erros.push(`${f.id}: ${c} fora do mapeamento do contrato`);
  }
  for (const item of itens) if (!usados.has(item)) erros.push(`${f.id}: ${item} não cobre nenhum critério`);

  const relatorios = readdirSync(`${f.pasta}/avaliacoes`)
    .filter((a) => a.endsWith('.md'))
    .sort();
  const ultimo = relatorios.length ? `${f.pasta}/avaliacoes/${relatorios.at(-1)}` : null;
  if (f.relatorioMaisRecente !== ultimo)
    erros.push(`${f.id}: estado.json aponta ${f.relatorioMaisRecente}, o mais recente é ${ultimo}`);
  if (f.status === 'concluida') {
    const texto = ultimo ? readFileSync(ultimo, 'utf8') : '';
    if (!/^Resultado: APROVADO\s*$/m.test(texto)) erros.push(`${f.id}: concluída sem relatório aprovado`);
    for (const item of itens) {
      if (!new RegExp(`^\\| ${item} \\| APROVADO \\|`, 'm').test(texto))
        erros.push(`${f.id}: ${item} sem APROVADO no relatório`);
    }
  }
}
for (const c of criterios.filter((c) => c.startsWith('X-')))
  if (!mapeados.has(c)) erros.push(`${c} fora de todos os contratos`);

if (erros.length) {
  console.error(`documentos: ${erros.length} problema(s)\n- ${erros.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `documentos: ${features.length} features, ${criterios.length} critérios, ${arestas.length} dependências, tudo rastreado`,
);
