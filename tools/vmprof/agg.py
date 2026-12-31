import subprocess, sys, collections, re
bench = sys.argv[1]
want = int(sys.argv[2]) if len(sys.argv) > 2 else 6
extra = sys.argv[3:]
leaf = collections.Counter(); incl = collections.Counter(); total = 0; runs = 0; tries = 0
while runs < want and tries < want * 8:
    tries += 1
    p = subprocess.run(["python3", "sampler.py", "dom_bench_main" if extra else "cli_main", bench, "--hz", "2000", "--top", "200"] + extra, capture_output=True, text=True)
    if p.returncode != 0:
        continue
    sec = None; n = 0
    for line in p.stdout.splitlines():
        m = re.match(r"samples (\d+)", line)
        if m:
            n = int(m.group(1)); continue
        if line.startswith("== self"):
            sec = "leaf"; continue
        if line.startswith("== inclusive"):
            sec = "incl"; continue
        if line.startswith("== top"):
            sec = None; continue
        m = re.match(r"\s*[\d.]+%\s+(\d+)\s+(.*)", line)
        if m and sec:
            (leaf if sec == "leaf" else incl)[m.group(2)] += int(m.group(1))
    if n < 20:
        continue
    total += n; runs += 1
print(f"{bench} runs={runs} samples={total}")
def show(title, c):
    print(title)
    for k, v in c.most_common(16):
        print(f"{100*v/max(1,total):6.2f}% {v:6d}  {k}")
show("== self ==", leaf); show("== inclusive ==", incl)
