#!/usr/bin/env python3
import os, re, subprocess, sys, json
import pathlib
ROOT = sys.argv[1] if len(sys.argv) > 1 else str(pathlib.Path(__file__).resolve().parent.parent / "test262")          # test262 checkout or vendored dir
BIN = sys.argv[2] if len(sys.argv) > 2 else str(pathlib.Path(__file__).resolve().parent.parent / "sangre_js")
DIRS = sys.argv[3].split(',') if len(sys.argv) > 3 else ['test']
ALLOWED_FEATURES = set()
ALLOWED_INCLUDES = {'assert.js', 'compareArray.js', 'propertyHelper.js'}
SKIP_FLAGS = {'module', 'async', 'onlyStrict', 'raw'}

def meta(src):
    m = re.search(r'/\*---(.*?)---\*/', src, re.S)
    return m.group(1) if m else ''

def listval(md, key):
    m = re.search(r'^\s*' + key + r':\s*\[(.*?)\]', md, re.M | re.S)
    if m:
        return [x.strip() for x in m.group(1).replace('\n', ' ').split(',') if x.strip()]
    m = re.search(r'^' + key + r':\s*\n((?:\s+- .*\n?)+)', md, re.M)
    if m:
        return [x.strip()[2:].strip() for x in m.group(1).splitlines() if x.strip()]
    return []

harness = {h: open(os.path.join(ROOT, 'harness', h)).read() for h in ALLOWED_INCLUDES}
sta = open(os.path.join(ROOT, 'harness', 'sta.js')).read()

files = []
for d in DIRS:
    for dp, dn, fn in os.walk(os.path.join(ROOT, d)):
        for f in fn:
            if f.endswith('.js') and not f.endswith('_FIXTURE.js'):
                files.append(os.path.join(dp, f))
files.sort()
passed = failed = skipped = 0
fails = []
for path in files:
    src = open(path, encoding='utf-8').read()
    md = meta(src)
    flags = set(listval(md, 'flags'))
    feats = set(listval(md, 'features'))
    incs = listval(md, 'includes')
    if flags & SKIP_FLAGS or not feats <= ALLOWED_FEATURES or not set(incs) <= ALLOWED_INCLUDES:
        skipped += 1
        continue
    neg = re.search(r'negative:\s*\n\s*phase:\s*(\w+)\s*\n\s*type:\s*(\w+)', md)
    parts = []
    if 'raw' not in flags:
        parts.append(sta)
        parts.append(harness['assert.js'])
        for i in incs:
            if i == 'assert.js': continue
            parts.append(harness[i])
    parts.append(src)
    code = '\n'.join(parts)
    tmp = '/tmp/t262_case.js'
    open(tmp, 'w', encoding='utf-8').write(code)
    try:
        p = subprocess.run([BIN, tmp], capture_output=True, text=True, timeout=20)
        rc, err = p.returncode, p.stderr.strip()
    except subprocess.TimeoutExpired:
        rc, err = -1, 'timeout'
    if neg:
        ok = rc != 0 and neg.group(2) in err
    else:
        ok = rc == 0
    if ok:
        passed += 1
    else:
        failed += 1
        fails.append((os.path.relpath(path, ROOT), err.splitlines()[0] if err else 'rc=%d' % rc))
print('selected', passed + failed, 'passed', passed, 'failed', failed, 'skipped', skipped)
if '-v' in sys.argv:
    for f, e in fails:
        print('FAIL', f, '::', e[:150])
