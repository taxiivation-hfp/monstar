# Working notes

## What has been checked

Almost nothing. This is Windows 10 with no WSL and Docker off, 16 GB of memory. Rattle's compiler needs x86-64 Linux, 32 GiB and four to six hours to build, so **no file here has been through the Rattle compiler, and no contract is proved.**

Three weaker checks are written. Only the last has run, once, on one crate, because the machine was out of memory:

| Check | Tool | What a pass means | What it doesn't | State |
|---|---|---|---|---|
| `tools/check-specs.sh CRATE` | AnTT, built for Windows with the shims and patch in `toolchain/` | Each theorem in `specs/` is proved | That the code meets its contract | Never run: AnTT isn't built |
| `tools/check-syntax.py FILE` | Rattle's own grammar, evaluated by AnTT | The file parses | Names, types, borrows, contracts | Never run: AnTT isn't built |
| `tools/check-rust.sh CRATE` | rustc on the file with its clauses stripped | As Rust, it type checks and its tests pass | Anything about Rattle | `cache` passed, the rest never ran |

Neither the shims nor the patch has been compiled, so they may need work first.

## To go on

1. `tools/check-rust.sh $(ls crates)`, a few minutes at most. Fix what fails.
2. `tools/build-antt.sh`. It can be stopped and started again.
3. `tools/check-specs.sh` for each crate with a `specs/` folder, and `tools/check-syntax.py` for each `.rt` file. Try the syntax check first on a file from Rattle's own tests, and on a broken one.
4. On a Linux machine with 32 GiB: Rattle's compiler, which is the first check that says anything about the contracts.

## Where to learn the language

All under `E:/MONSTAR/toolchains/rattle`: `rattle/docs/GUIDE.md`, `skills/rattle/SKILL.md`, `skills/antt/SKILL.md`, `rattle/tests/dialect/README.md`, and the programs in `rattle/tests/first_programs` (Rust dialect) and `rattle/tests/programs` (contracts). A library function exists only if `grep` finds it in `rattle/library/*/src`.

## Syntax that is easy to get wrong

- A clause is AnTT: `f a b`, not `f(a, b)`. `length xs.now`, not `xs.len()`. Spaces go around every operator, also inside brackets: `[ x ]`.
- Clauses go between the signature and the body. A second clause of a kind needs a name: `ensures value { .. }`.
- `result ≡ true` for a `Bool`. A `Bool` alone isn't a proposition.
- `x: &T` is `x.now`. `x: &mut T` is `x.old` and `x.new`.
- `u8` to `u64` and `usize` are `ℕ`, so `-` stops at 0. A `&str` is the list of its bytes.
- In plain Rattle `+`, `-`, `*`, `[i]` and `as` are goals, so `requires` has to rule out overflow. A type that goes out of scope needs `#[derive(Drop)]`.
- An AnTT file imports everything by name, also `ℕ`, `≡` and `+`. Write `abbrev pub` for a spec, so that proofs see inside.
- In AnTT write `suc n` in patterns, never `n + 1`. A definition's signature and its clauses are separate lines.
- `HashMap::new()` has a fixed seed. For keys that come from a request, use `HashMap::with_hasher(RandomState::new())` and name `RandomState` in the type.

These come from the docs and examples. No file of the port has confirmed them.
