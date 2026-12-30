#!/usr/bin/env python3
import os, re, subprocess, sys, json
import pathlib
import atexit, tempfile
ROOT = str(pathlib.Path(__file__).resolve().parent.parent / "test262")          # test262 checkout or vendored dir
_BASE = pathlib.Path(__file__).resolve().parent.parent
# The command-line runner is built with `blood build cli` (root) or `blood build` inside cli/.
BIN = str(_BASE / "sangre_js_cli")
if not pathlib.Path(BIN).exists() and (_BASE / "cli" / "sangre_js_cli").exists():
    BIN = str(_BASE / "cli" / "sangre_js_cli")
DIRS = ['test']
ALLOWED_FEATURES = {'destructuring-binding', 'destructuring-assignment', 'default-parameters', 'rest-parameters', 'class', 'computed-property-names', 'new.target', 'super', 'Symbol', 'Symbol.prototype.description', 'Symbol.iterator', 'Symbol.toPrimitive', 'Symbol.hasInstance', 'Symbol.toStringTag', 'Map', 'Set', 'WeakMap', 'WeakSet', 'symbols-as-weakmap-keys', 'Promise', 'Promise.allSettled', 'Promise.any', 'Promise.prototype.finally', 'promise-with-resolvers', 'AggregateError', 'generators', 'async-functions', 'regexp-named-groups', 'regexp-lookbehind', 'regexp-dotall', 'regexp-match-indices', 'Symbol.match', 'Symbol.matchAll', 'Symbol.replace', 'Symbol.search', 'Symbol.split', 'String.prototype.matchAll', 'String.prototype.replaceAll', 'class-fields-public', 'class-fields-private', 'class-methods-private', 'class-static-fields-public', 'class-static-fields-private', 'class-static-methods-private', 'class-static-block', 'class-fields-private-in', 'async-iteration', 'Symbol.asyncIterator'}
ALLOWED_INCLUDES = {'assert.js', 'compareArray.js', 'propertyHelper.js', 'asyncHelpers.js', 'promiseHelper.js', 'assertRelativeDateMs.js', 'dateConstants.js', 'compareIterator.js', 'regExpUtils.js'}
SKIP_FLAGS = {'module', 'onlyStrict', 'raw'}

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

# Optional: --manifest=FILE runs only the files listed in FILE (paths relative to ROOT),
# for example test262/manifest-core.txt for the original subset.
MANIFEST = None
args = []
for a in sys.argv[1:]:
    if a.startswith('--manifest='):
        MANIFEST = a[len('--manifest='):]
    else:
        args.append(a)
ROOT = args[0] if len(args) > 0 and args[0] != '-v' else ROOT
BIN = args[1] if len(args) > 1 else BIN
DIRS = args[2].split(',') if len(args) > 2 and args[2] != '-v' else DIRS

harness = {h: open(os.path.join(ROOT, 'harness', h)).read() for h in ALLOWED_INCLUDES}
harness['doneprintHandle.js'] = open(os.path.join(ROOT, 'harness', 'doneprintHandle.js')).read()
sta = open(os.path.join(ROOT, 'harness', 'sta.js')).read()

files = []
if MANIFEST:
    for line in open(MANIFEST):
        line = line.strip()
        if line:
            files.append(os.path.join(ROOT, line))
else:
    for d in DIRS:
        for dp, dn, fn in os.walk(os.path.join(ROOT, d)):
            for f in fn:
                if f.endswith('.js') and not f.endswith('_FIXTURE.js'):
                    files.append(os.path.join(dp, f))
files.sort()
# Each run uses its own temp file so concurrent runs do not interfere.
_fd, tmp = tempfile.mkstemp(prefix='t262_case_', suffix='.js')
os.close(_fd)
atexit.register(lambda: os.path.exists(tmp) and os.remove(tmp))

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
    is_async = 'async' in flags
    if 'raw' not in flags:
        parts.append(sta)
        parts.append(harness['assert.js'])
        if is_async:
            parts.append('function print(msg) { console.log(msg); }')
            parts.append(harness['doneprintHandle.js'])
        for i in incs:
            if i == 'assert.js': continue
            parts.append(harness[i])
    parts.append(src)
    code = '\n'.join(parts)
    with open(tmp, 'w', encoding='utf-8') as out:
        out.write(code)
    try:
        p = subprocess.run([BIN, tmp], capture_output=True, text=True, timeout=20)
        rc, err = p.returncode, p.stderr.strip()
    except subprocess.TimeoutExpired:
        rc, err = -1, 'timeout'
    if is_async and 'raw' not in flags:
        out_text = p.stdout if rc != -1 else ''
        ok = rc == 0 and 'Test262:AsyncTestComplete' in out_text and 'Test262:AsyncTestFailure' not in out_text
        if not ok and not err:
            lines = [l for l in out_text.splitlines() if 'Test262:' in l]
            err = lines[0] if lines else 'async test did not complete'
    elif neg:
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
