#!/usr/bin/env python3
"""Sampling profiler for sangre-js runs, no external tools needed.

Starts the target under ptrace (PTRACE_SEIZE + PTRACE_INTERRUPT), periodically
interrupts it, reads RIP and the frame-pointer chain (the Blood build keeps
frame pointers), maps addresses to symbols with nm, and attributes samples.
The target is capped at 1 GiB of address space and pinned to core 0.

usage: sampler.py BINARY SCRIPT.js [--hz 1000] [--top N]
"""
import ctypes, os, sys, time, bisect, resource, subprocess, collections

libc = ctypes.CDLL("libc.so.6", use_errno=True)
PTRACE_SEIZE, PTRACE_INTERRUPT, PTRACE_GETREGS, PTRACE_CONT = 0x4206, 0x4207, 12, 7
PTRACE_SETOPTIONS = 0x4200

class Regs(ctypes.Structure):
    _fields_ = [(n, ctypes.c_ulonglong) for n in "r15 r14 r13 r12 rbp rbx r11 r10 r9 r8 rax rcx rdx rsi rdi orig_rax rip cs eflags rsp ss fs_base gs_base ds es fs gs".split()]

def load_syms(path):
    syms = []
    for extra in ([], ["-D"]):
        out = subprocess.run(["nm", "-n"] + extra + [path], capture_output=True, text=True).stdout
        for line in out.splitlines():
            p = line.split()
            if len(p) == 3 and p[1] in "tTwW":
                syms.append((int(p[0], 16), p[2]))
    if True:
        out = subprocess.run(["readelf", "-sW", path], capture_output=True, text=True).stdout
        for line in out.splitlines():
            p = line.split()
            if len(p) >= 8 and p[3] == "FUNC" and p[2] != "0":
                syms.append((int(p[1], 16), p[7]))
    syms.sort()
    return syms

class Modules:
    """Executable mappings (main binary and shared libraries) with their symbols."""
    def __init__(self):
        self.mods = []  # (start, end, base, syms, label)
    def load(self, pid, binary):
        seen = set()
        mods = []
        zero_base = {}
        for line in open("/proc/%d/maps" % pid):
            p = line.split()
            if len(p) < 6 or not p[5].startswith("/"):
                continue
            if p[2] == "00000000":
                zero_base[p[5]] = int(p[0].split("-")[0], 16)
            if "x" not in p[1]:
                continue
            start, end = [int(x, 16) for x in p[0].split("-")]
            off = int(p[2], 16)
            base = start - off
            key = p[5]
            syms = None
            for m in mods:
                if m[4] == key: syms = m[3]
            if syms is None:
                syms = load_syms(key)
            mods.append((start, end, base, syms, key))
        self.mods = [(s, e, zero_base.get(k, b), syms, k) for s, e, b, syms, k in mods]
    def ready(self, binary):
        return any(m[4] == binary for m in self.mods)
    def sym(self, a):
        for start, end, base, syms, key in self.mods:
            if start <= a < end:
                rel = a - base
                addrs = [s[0] for s in syms]
                i = bisect.bisect_right(addrs, rel) - 1
                label = short(syms[i][1]) if i >= 0 else "?"
                if not key.endswith(binary_name):
                    label = key.rsplit("/", 1)[-1] + "!" + label
                return label
        return "?"

binary_name = ""

def short(name):
    if name.startswith("blood$"):
        name = name[6:]
    name = name.split("$")[0]
    parts = name.rsplit("_", 1)
    if len(parts) == 2 and len(parts[1]) >= 16 and all(c in "0123456789abcdef" for c in parts[1]):
        name = parts[0]
    if name.startswith("sangre_js_sangre_js."):
        name = name[len("sangre_js_sangre_js."):]
    return name

def main():
    args = sys.argv[1:]
    hz = 1000; top = 25
    if "--hz" in args:
        i = args.index("--hz"); hz = int(args[i + 1]); del args[i:i + 2]
    if "--top" in args:
        i = args.index("--top"); top = int(args[i + 1]); del args[i:i + 2]
    binary = os.path.abspath(args[0]); script = args[1]
    def sym(a):
        i = bisect.bisect_right(addrs, a) - 1
        
    # Load symbols before the child starts so symbol parsing does not eat the run.
    for pre in [os.path.abspath(args[0]), "/lib/x86_64-linux-gnu/libc.so.6", "/lib64/ld-linux-x86-64.so.2"]:
        try:
            load_syms(pre)
        except Exception:
            pass
    pid = os.fork()
    if pid == 0:
        # Trace ourselves and stop at exec, so even short runs wait until the maps are read.
        os.kill(os.getpid(), 19)  # SIGSTOP until the parent has seized us
        resource.setrlimit(resource.RLIMIT_AS, (1 << 30, 1 << 30))
        os.sched_setaffinity(0, {0})
        os.execv(binary, [binary, script] + args[2:])
    _, st = os.waitpid(pid, os.WUNTRACED)  # child stopped itself before exec
    libc.ptrace(PTRACE_SEIZE, pid, None, None)
    libc.ptrace(PTRACE_SETOPTIONS, pid, None, ctypes.c_void_p(0x10))  # PTRACE_O_TRACEEXEC
    libc.ptrace(PTRACE_CONT, pid, None, None)
    _, st = os.waitpid(pid, 0)  # exec event: the image is mapped and the child is stopped
    global binary_name
    binary_name = binary.rsplit("/", 1)[-1]
    mods = Modules()
    for _ in range(3000):
        try:
            mods.load(pid, binary)
        except OSError:
            pass
        if mods.ready(binary): break
        time.sleep(0.001)
    if not mods.ready(binary):
        sys.exit("could not find load base")
    leaf = collections.Counter(); incl = collections.Counter(); stacks = collections.Counter()
    samples = 0; t0 = time.perf_counter(); interval = 1.0 / hz
    status = None
    libc.ptrace(PTRACE_CONT, pid, None, None)
    mem = None
    for _ in range(50):
        try:
            mem = open("/proc/%d/mem" % pid, "rb", buffering=0); break
        except PermissionError:
            time.sleep(0.001)
    if mem is None:
        mem = open("/proc/%d/mem" % pid, "rb", buffering=0)
    while True:
        time.sleep(interval)
        if libc.ptrace(PTRACE_INTERRUPT, pid, None, None) == -1:
            break
        _, st = os.waitpid(pid, 0)
        if os.WIFEXITED(st) or os.WIFSIGNALED(st):
            status = st; break
        regs = Regs()
        libc.ptrace(PTRACE_GETREGS, pid, None, ctypes.byref(regs))
        frames = [regs.rip]
        bp = regs.rbp
        for _ in range(96):
            if bp == 0 or bp % 8: break
            try:
                mem.seek(bp); data = mem.read(16)
            except Exception:
                break
            if len(data) < 16: break
            nbp = int.from_bytes(data[:8], 'little'); ret = int.from_bytes(data[8:], 'little')
            if ret == 0: break
            frames.append(ret - 1)
            if nbp <= bp: break
            bp = nbp
        ns = [mods.sym(a) for a in frames]
        leaf[ns[0]] += 1
        for n in set(ns): incl[n] += 1
        stacks[tuple(reversed(ns))] += 1
        samples += 1
        libc.ptrace(PTRACE_CONT, pid, None, None)
    if status is None:
        _, status = os.waitpid(pid, 0)
    wall = time.perf_counter() - t0
    print("samples %d wall_s %.3f exit %s" % (samples, wall, os.WEXITSTATUS(status) if os.WIFEXITED(status) else "signal"))
    print("== self (leaf) ==")
    for n, c in leaf.most_common(top):
        print("%6.2f%%  %6d  %s" % (100 * c / max(1, samples), c, n))
    print("== inclusive ==")
    for n, c in incl.most_common(top):
        print("%6.2f%%  %6d  %s" % (100 * c / max(1, samples), c, n))
    print("== top stacks ==")
    for st_, c in stacks.most_common(6):
        print("%6.2f%%  %s" % (100 * c / max(1, samples), " > ".join(st_[-10:])))

if __name__ == "__main__":
    main()
