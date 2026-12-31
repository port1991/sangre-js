#!/usr/bin/env python3
"""Build and run the DOM event dispatch benchmark.

  python3 tools/dom_bench/run.py build OUT
  python3 tools/dom_bench/run.py run BINARY [RUNS]
  python3 tools/dom_bench/run.py alloc BINARY

The benchmark is not a workspace member, so normal builds, tests and lints do
not see a second main. Building swaps it into cli/main.blood and restores the
original file afterwards.

Default workload: 1000 listeners, 10000 clicks, a 30-level tree, mixed mode.
Set DOM_BENCH_ARGS to override, e.g. DOM_BENCH_ARGS="100 1000 30 inline".
"""
import os, resource, shutil, statistics, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLOOD = os.environ.get("BLOOD", os.path.expanduser("~/.blood/toolchains/v0.0.26/blood"))

def build(out):
    main = os.path.join(ROOT, "cli", "main.blood")
    fd, saved = tempfile.mkstemp(suffix=".blood")
    os.close(fd)
    shutil.copyfile(main, saved)
    try:
        shutil.copyfile(os.path.join(os.path.dirname(__file__), "main.blood.txt"), main)
        return subprocess.run([BLOOD, "build", "cli", "-o", os.path.abspath(out), "--symbols"], cwd=ROOT).returncode
    finally:
        shutil.copyfile(saved, main)
        os.remove(saved)

def limits():
    resource.setrlimit(resource.RLIMIT_AS, (2 << 30, 2 << 30))

def run(binary, runs):
    args = os.environ.get("DOM_BENCH_ARGS", "1000 10000 30 mixed").split()
    times = []
    last = ""
    cpu = str(min(os.sched_getaffinity(0)))
    for _ in range(runs):
        p = subprocess.run(["taskset", "-c", cpu, os.path.abspath(binary)] + args,
                           capture_output=True, text=True, preexec_fn=limits)
        if p.returncode != 0:
            print(p.stdout, p.stderr)
            return 1
        last = "\n".join(l[len("RESULT "):] for l in p.stdout.splitlines() if l.startswith("RESULT "))
        for tok in last.split():
            if tok.startswith("wall_ms="):
                times.append(float(tok.split("=")[1]))
    print(last)
    print("median_wall_ms %.2f runs %s" % (statistics.median(times), [round(t, 2) for t in times]))
    return 0

def alloc(binary):
    args = os.environ.get("DOM_BENCH_ARGS", "1000 10000 30 mixed").split()
    with tempfile.TemporaryDirectory() as d:
        lib = os.path.join(d, "alloc.so")
        src = os.path.join(os.path.dirname(__file__), "alloc.c")
        subprocess.run(["cc", "-shared", "-fPIC", "-O2", "-o", lib, src, "-ldl"], check=True)
        env = dict(os.environ, LD_PRELOAD=lib)
        counts = []
        for clicks in ["0", args[1]]:
            a = list(args)
            a[1] = clicks
            p = subprocess.run([os.path.abspath(binary)] + a, env=env, capture_output=True, text=True, preexec_fn=limits)
            if p.returncode != 0:
                print(p.stdout, p.stderr)
                return 1
            c = {}
            for line in p.stderr.splitlines():
                if line.startswith("libc_allocations="):
                    c = {k: int(v) for k, v in (t.split("=") for t in line.split())}
            counts.append(c)
        print("libc allocations during clicks (excluding setup): %d allocations, %d requested bytes" % (
            counts[1]["libc_allocations"] - counts[0]["libc_allocations"],
            counts[1]["libc_requested_bytes"] - counts[0]["libc_requested_bytes"]))
        return 0

if __name__ ==  "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "build":
        sys.exit(build(sys.argv[2]))
    if len(sys.argv) >= 3 and sys.argv[1] == "run":
        sys.exit(run(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 3))
    if len(sys.argv) >= 3 and sys.argv[1] == "alloc":
        sys.exit(alloc(sys.argv[2]))
    print(__doc__)
    sys.exit(2)
