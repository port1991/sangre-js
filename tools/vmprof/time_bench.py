#!/usr/bin/env python3
"""Median wall time of pinned, memory-capped sangre-js benchmark runs.
usage: time_bench.py RUNS CMD...   (CMD gets no shell; RLIMIT_AS 1 GiB, core 0)"""
import subprocess, sys, time, statistics, resource
runs = int(sys.argv[1]); cmd = sys.argv[2:]
def lim():
    resource.setrlimit(resource.RLIMIT_AS, (1 << 30, 1 << 30))
ts = []
for _ in range(runs):
    t0 = time.perf_counter()
    p = subprocess.run(["taskset", "-c", "0"] + cmd, capture_output=True, text=True, preexec_fn=lim, timeout=300)
    ts.append((time.perf_counter() - t0) * 1000)
    if p.returncode != 0:
        print("FAILED", p.returncode, p.stderr[:200]); sys.exit(1)
print("%s median_ms %.1f min_ms %.1f runs %s" % (" ".join(cmd[1:]), statistics.median(ts), min(ts), [round(x, 1) for x in ts]))
