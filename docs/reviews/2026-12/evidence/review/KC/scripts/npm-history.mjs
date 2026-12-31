// Reads npm registry "packument" JSON files (paths given as arguments) and prints
// the release history: dist-tags, versions with publish time, sizes, peer pins,
// deprecation and provenance flags. Read-only; no network.
import { readFileSync } from 'node:fs';
for (const path of process.argv.slice(2)) {
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  console.log('==================', doc.name);
  console.log('dist-tags:', JSON.stringify(doc['dist-tags']));
  console.log('license:', doc.license, '| maintainers:', (doc.maintainers || []).length, '| created:', doc.time?.created, '| modified:', doc.time?.modified);
  const versions = Object.keys(doc.versions || {});
  const rows = versions.map((v) => {
    const d = doc.versions[v];
    return {
      v,
      time: doc.time?.[v],
      unpackedKB: d.dist?.unpackedSize ? Math.round(d.dist.unpackedSize / 1024) : null,
      files: d.dist?.fileCount ?? null,
      deprecated: d.deprecated ? String(d.deprecated).slice(0, 80) : '',
      provenance: d.dist?.attestations ? 'yes' : 'no',
      engines: JSON.stringify(d.engines || {}),
      peers: JSON.stringify(d.peerDependencies || {}),
      deps: JSON.stringify(d.dependencies || {}),
      publisher: d._npmUser?.name ? (d._npmUser.name.startsWith('GitHub') ? 'github-actions(trusted)' : 'user-account') : '?',
    };
  });
  rows.sort((a, b) => String(a.time).localeCompare(String(b.time)));
  let prev = null;
  for (const r of rows) {
    const t = r.time ? new Date(r.time) : null;
    const gap = prev && t ? ((t - prev) / 86400000).toFixed(2) + ' d' : '';
    prev = t;
    console.log([r.v.padEnd(12), r.time, ('+' + gap).padEnd(10), 'unpacked=' + r.unpackedKB + 'KB', 'files=' + r.files, 'prov=' + r.provenance, 'by=' + r.publisher, r.deprecated ? 'DEPRECATED:' + r.deprecated : ''].join('  '));
    console.log('     engines=' + r.engines + ' peers=' + r.peers + ' deps=' + r.deps);
  }
}
