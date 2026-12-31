// Prints the per-release API size record the kernel keeps (scripts/kernel/api-oracle/history.json).
import { readFileSync } from 'node:fs';
const doc = JSON.parse(readFileSync(process.argv[2], 'utf8'));
console.log(doc.$comment);
for (const p of doc.points) {
  console.log([p.label.padEnd(14), p.date, 'ruleset=' + p.ruleset, JSON.stringify(p.size), 'consensus=' + p.consensus, 'house=' + p.house].join('  '));
}
