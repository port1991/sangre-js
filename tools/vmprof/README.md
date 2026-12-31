# VM profiling tools

Scripts used for the measurements in docs/vm.md. Nothing here is built by
`blood check`; the DOM step-count harness is stored as `dom_bench.blood.txt`
so it is not picked up as a second `main`.

- `time_bench.py RUNS CMD...`: median wall time, core 0, 1 GiB address-space cap.
- `sampler.py BINARY SCRIPT.js [--hz N] [--top N] [args...]`: ptrace sampling profiler.
- `agg.py SCRIPT.js RUNS [extra args...]`: merges several sampler runs.
- `dom_bench.blood.txt`: harness. Copy it over `cli/main.blood` to build it,
  then restore `cli/main.blood`. Usage: `dom_bench script.js clicks [steps]`.
- `bench/`: benchmark scripts.
- `profiles_main.txt`: aggregated profiles on main `5e5e0826`.

Build the CLI with `blood build cli/main.blood -o cli_plain --symbols`
(under `ulimit -v 4194304`).
