# Line-length census of the prose lines in a folder of Markdown records.
# Usage: python3 -I linelen.py <folder>   (README.md is skipped; headings, tables and fenced code are excluded)
import sys, glob, statistics, os
d = sys.argv[1]
files = sorted(f for f in glob.glob(os.path.join(d, '*.md')) if os.path.basename(f) != 'README.md')
L = []
for f in files:
    fence = False
    for l in open(f, encoding='utf8').read().split('\n'):
        if l.startswith('```'):
            fence = not fence
            continue
        if fence or not l.strip() or l.startswith('|') or l.startswith('#'):
            continue
        L.append(len(l))
L.sort()
print('files', len(files), 'prose lines', len(L), 'median', statistics.median(L),
      'p90', L[int(len(L) * 0.9)], 'max', L[-1],
      'share at most 80: %.1f%%' % (100 * sum(1 for x in L if x <= 80) / len(L)))
