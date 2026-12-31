#!/usr/bin/env python3
import os, re, resource, subprocess, sys, json
import pathlib
import tempfile
import concurrent.futures

ROOT = str(pathlib.Path(__file__).resolve().parent.parent / "test262")          # test262 checkout or vendored dir
_BASE = pathlib.Path(__file__).resolve().parent.parent
# The command-line runner is built with `blood build cli` (root) or `blood build` inside cli/.
BIN = str(_BASE / "sangre_js_cli")
if not pathlib.Path(BIN).exists() and (_BASE / "cli" / "sangre_js_cli").exists():
    BIN = str(_BASE / "cli" / "sangre_js_cli")
DIRS = ['test']
ALLOWED_FEATURES = {'destructuring-binding', 'destructuring-assignment', 'default-parameters', 'rest-parameters', 'class', 'computed-property-names', 'new.target', 'super', 'Symbol', 'Symbol.prototype.description', 'Symbol.iterator', 'Symbol.toPrimitive', 'Symbol.hasInstance', 'Symbol.toStringTag', 'Map', 'Set', 'WeakMap', 'WeakSet', 'symbols-as-weakmap-keys', 'Promise', 'Promise.allSettled', 'Promise.any', 'Promise.prototype.finally', 'promise-with-resolvers', 'AggregateError', 'generators', 'async-functions', 'regexp-named-groups', 'regexp-lookbehind', 'regexp-dotall', 'regexp-match-indices', 'Symbol.match', 'Symbol.matchAll', 'Symbol.replace', 'Symbol.search', 'Symbol.split', 'String.prototype.matchAll', 'String.prototype.replaceAll', 'class-fields-public', 'class-fields-private', 'class-methods-private', 'class-static-fields-public', 'class-static-fields-private', 'class-static-methods-private', 'class-static-block', 'class-fields-private-in', 'async-iteration', 'optional-chaining', 'Symbol.asyncIterator'}
ALLOWED_INCLUDES = {'assert.js', 'compareArray.js', 'propertyHelper.js', 'asyncHelpers.js', 'promiseHelper.js', 'assertRelativeDateMs.js', 'dateConstants.js', 'compareIterator.js', 'regExpUtils.js'}
SKIP_FLAGS = {'module', 'onlyStrict', 'raw'}

# Per-process address-space cap (MiB) and parallel worker cap to protect shared machines.
MEM_LIMIT_MB = int(os.environ.get('T262_MEM_MB', '1024'))
MEM_LIMIT_BYTES = MEM_LIMIT_MB * 1024 * 1024 if MEM_LIMIT_MB > 0 else 0
DEFAULT_WORKERS = min(4, max(1, (os.cpu_count() or 2) // 2))
WORKERS = max(1, int(os.environ.get('T262_WORKERS', str(DEFAULT_WORKERS))))

def _apply_mem_limit():
    if MEM_LIMIT_BYTES > 0:
        resource.setrlimit(resource.RLIMIT_AS, (MEM_LIMIT_BYTES, MEM_LIMIT_BYTES))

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
VERBOSE = False
USE_VM = False
USE_TREE = False
args = []
for a in sys.argv[1:]:
    if a.startswith('--manifest='):
        MANIFEST = a[len('--manifest='):]
    elif a == '-v':
        VERBOSE = True
    elif a == '--vm':
        USE_VM = True
    elif a == '--tree':
        USE_TREE = True
    else:
        args.append(a)
ROOT = args[0] if len(args) > 0 else ROOT
BIN = args[1] if len(args) > 1 else BIN
DIRS = args[2].split(',') if len(args) > 2 else DIRS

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

def run_one(path):
    src = open(path, encoding='utf-8').read()
    md = meta(src)
    flags = set(listval(md, 'flags'))
    feats = set(listval(md, 'features'))
    incs = listval(md, 'includes')
    if flags & SKIP_FLAGS or not feats <= ALLOWED_FEATURES or not set(incs) <= ALLOWED_INCLUDES:
        return ('skip', None, None)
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
    fd, tmp = tempfile.mkstemp(prefix='t262_case_', suffix='.js')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as out:
            out.write(code)
        try:
            p = subprocess.run(
                ([BIN, '--vm', tmp] if USE_VM else [BIN, '--tree', tmp] if USE_TREE else [BIN, tmp]),
                capture_output=True,
                text=True,
                timeout=20,
                preexec_fn=_apply_mem_limit,
            )
            rc, err, out_text = p.returncode, p.stderr.strip(), p.stdout
        except subprocess.TimeoutExpired:
            rc, err, out_text = -1, 'timeout', ''
        except MemoryError:
            rc, err, out_text = -9, 'memory limit', ''
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)

    hit_mem = (
        rc in (-9, -6, -11, 137, 134, 139)
        or 'exceeded the memory limit' in err
        or 'out of memory' in err.lower()
        or 'arena_out_of_memory' in err.lower()
        or 'cannot allocate memory' in err.lower()
        or 'memory allocation' in err.lower()
    )
    if hit_mem:
        return ('fail', os.path.relpath(path, ROOT), 'memory limit')

    if is_async and 'raw' not in flags:
        ok = rc == 0 and 'Test262:AsyncTestComplete' in out_text and 'Test262:AsyncTestFailure' not in out_text
        if not ok and not err:
            lines = [l for l in out_text.splitlines() if 'Test262:' in l]
            err = lines[0] if lines else 'async test did not complete'
    elif neg:
        ok = rc != 0 and neg.group(2) in err
    else:
        ok = rc == 0
    if ok:
        return ('pass', None, None)
    return ('fail', os.path.relpath(path, ROOT), err.splitlines()[0] if err else 'rc=%d' % rc)

passed = failed = skipped = 0
fails = []
if WORKERS == 1:
    results = map(run_one, files)
else:
    ex = concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS)
    results = ex.map(run_one, files)
for status, rel, reason in results:
    if status == 'skip':
        skipped += 1
    elif status == 'pass':
        passed += 1
    else:
        failed += 1
        fails.append((rel, reason))
if WORKERS != 1:
    ex.shutdown(wait=True)

print('selected', passed + failed, 'passed', passed, 'failed', failed, 'skipped', skipped)
if VERBOSE:
    for f, e in fails:
        print('FAIL', f, '::', e[:150])
