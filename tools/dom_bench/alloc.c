/* Counts libc allocations made by a benchmark process, including startup.
 * Build: cc -shared -fPIC -O2 -o /tmp/dom_alloc.so tools/dom_bench/alloc.c -ldl
 * Run:   LD_PRELOAD=/tmp/dom_alloc.so BINARY 1000 10000 30 mixed
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>

static unsigned long long calls, bytes;
extern void *__libc_malloc(size_t);
extern void *__libc_calloc(size_t, size_t);
extern void *__libc_realloc(void *, size_t);
extern void __libc_free(void *);

void *malloc(size_t n) { calls++; bytes += n; return __libc_malloc(n); }
void *calloc(size_t a, size_t b) { calls++; bytes += a * b; return __libc_calloc(a, b); }
void *realloc(void *p, size_t n) { calls++; bytes += n; return __libc_realloc(p, n); }
void free(void *p) { __libc_free(p); }

__attribute__((destructor)) static void report(void) {
    fprintf(stderr, "libc_allocations=%llu libc_requested_bytes=%llu\n", calls, bytes);
}
