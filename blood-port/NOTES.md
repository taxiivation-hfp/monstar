# Working notes: Blood 0.0.22 on Windows

The whole port compiles, so its files are the best examples of working syntax.

## Toolchain

| Command | Needs clang | Here |
|---|---|---|
| `blood check` | no | works |
| `blood test --engine vm` | no | runs pure tests, refuses any that touch the host |
| `blood test`, `blood build`, `blood run` | yes, 16 or later | not on Windows (no clang); work on the Ubuntu runner |

- `BLOOD_CC` picks the clang to use, so nothing has to be on `PATH`.
- `BLOOD_PKG_CACHE` moves the package cache, `BLOOD_JOBS` caps the threads.
- Packages come from the Blood repository itself: `blood pkg add http`, then `blood pkg lock`. The first lock clones the repository; a run that a timeout cut off left a `.lock` file in the cache that blocked the next one. Without it, the lock took under 2 minutes. Run it again after changing `package.blood`.
- A package may only use the capabilities `package.blood` gives it. `grants` can name each package once.

## Tiny program

Checked, and run by the VM's tests:

```blood
namespace hello

pub fn greet() -> str {
    "hello from hello\n"
}

pub fn main() needs { std.sys.Stdio } fails { std.sys.IoError } {
    std.sys.Stdio.write_out(greet())?
}

test "greets" {
    assert greet() == "hello from hello\n"
}
```

## Syntax that differs from what you would guess

- No imports. A file starts with `namespace a.b`; other code is reached by full name, `monstar.units.find_page(..)`.
- `let x = 0` can be reassigned. There is no `let mut`.
- Parameters borrow. Write `mut x` or `move x` in the signature, and again at the call for a local.
- `fn f(x: T) -> U needs { sql.Db } fails { Fail, sql.Error }`: services and failures are part of the type.
- `fail E {..}` raises, `f()?` passes on, `f() ?? default` recovers.
- `(try f()).ok()` turns a failing call into an `Option`.
- `try { .. } catch { Pat => .., e => .. }`: a catch-all binds with a bare name; `Type e =>` is a syntax error.
- `let .Some(x) = opt else { return .. }` and `if opt is .Some(x) { .. }`.
- Closures with types: `|mut st: State| -> u64 { st.n }`. Without: `{ a, b => a.cmp(b) }`. They can be passed to a call but not stored.
- No `+` on strings: `"$name"`, `"${expr}"`, or `s.push(..)`.
- No `as`: `n.to_u64()`, `n.to_i64()`.
- A slice such as `s[a..b]` borrows `s`. Add `.clone()` before `split` when the parts are kept.
- `.to_owned()` is for a `view`, `.clone()` for a `str`.
- A catch-all arm can print the error only when one error type is left. Otherwise write an arm per type.
- Call arguments are positional: `http.call(.Post, path, headers, body)`.
- A layer of a `shareable` service can only need `shareable` services.
- `std.os.args()` leaves out the program name.
- A failed bounds check or other trap stops the whole server, so prefer `get(i) ??` and `else` branches.
- `str`, `Vec<u8>` and arrays pass as `[u8]` without a conversion.

## Shape of the port

- One package, one folder per domain, namespaces `monstar.<domain>`; shared helpers are in `monstar` (`shared/`).
- A domain exposes `pub fn routes() -> Vec<http.Endpoint>` and `pub fn handle(route: u32, req: http.Request) -> http.Response needs {..} fails { monstar.Fail, sql.Error }`, where `route` is the index into `routes()`. `server/app.blood` joins them.
- Expected errors are `fail monstar.not_found("..")` and its siblings. `sql.Error` answers 500.
- Tables are in `db/schema.blood`. Queries only through `sql"..."`, which binds every value.
- Settings only through `monstar.Config.setting(name)`; time and randomness through `monstar.now_ms()`, `monstar.new_id()`, `monstar.random_hex(n)`.
- Outside services are called with `http.Client` and tested only with `http.Client.Stub`.
- Tests sit next to the code as `*_tests.blood` and run in memory: `provide { std.sys.Clock.Fixed, sql.sqlite.Memory, .. }`.
