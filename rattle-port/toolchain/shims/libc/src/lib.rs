// Never compiled yet.
//! The part of `libc` that AnTT calls, over kernel32.
//!
//! AnTT maps far more address space than it touches and relies on Unix to commit pages on first use.
//! Windows wants an explicit commit, so a readable mapping is only reserved here, and a vectored
//! exception handler commits a block when a thread first touches it. A `PROT_NONE` mapping is
//! reserved as `PAGE_NOACCESS`, which the handler leaves alone, so touching it still faults.
#![allow(non_camel_case_types, clippy::missing_safety_doc)]

use std::ffi::c_void;
use std::sync::Once;

pub type c_int = i32;
pub type c_ulong = u64;
pub type pid_t = i32;
pub type sighandler_t = usize;
pub type rlim_t = u64;

#[repr(C)]
pub struct rlimit {
    pub rlim_cur: rlim_t,
    pub rlim_max: rlim_t,
}

pub const RLIMIT_AS: c_int = 9;
pub const RLIMIT_DATA: c_int = 2;
pub const RLIM_INFINITY: rlim_t = u64::MAX;
pub const ENOMEM: c_int = 8; // ERROR_NOT_ENOUGH_MEMORY
pub const EPERM: c_int = 5; // ERROR_ACCESS_DENIED
pub const PROT_NONE: c_int = 0;
pub const PROT_READ: c_int = 1;
pub const PROT_WRITE: c_int = 2;
pub const MAP_PRIVATE: c_int = 2;
pub const MAP_ANON: c_int = 0x20;
pub const MAP_ANONYMOUS: c_int = 0x20;
pub const MAP_NORESERVE: c_int = 0x4000;
pub const MAP_FAILED: *mut c_void = !0 as *mut c_void;
pub const MADV_FREE: c_int = 8;
pub const _SC_PAGESIZE: c_int = 30;
pub const SIGABRT: c_int = 22;
pub const SIG_DFL: sighandler_t = 0;
pub const SIG_ERR: sighandler_t = !0;
pub const STDERR_FILENO: c_int = 2;

const MEM_COMMIT: u32 = 0x1000;
const MEM_RESERVE: u32 = 0x2000;
const MEM_DECOMMIT: u32 = 0x4000;
const MEM_RELEASE: u32 = 0x8000;
const PAGE_NOACCESS: u32 = 1;
const PAGE_READWRITE: u32 = 4;
const BLOCK: usize = 256 << 10;

#[repr(C)]
struct MemoryInfo {
    base: usize,
    allocation_base: usize,
    allocation_protect: u32,
    partition: u16,
    region_size: usize,
    state: u32,
    protect: u32,
    kind: u32,
}

#[repr(C)]
struct ExceptionRecord {
    code: u32,
    flags: u32,
    next: *mut ExceptionRecord,
    address: *mut c_void,
    count: u32,
    information: [usize; 15],
}

#[repr(C)]
struct ExceptionPointers {
    record: *mut ExceptionRecord,
    context: *mut c_void,
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn VirtualAlloc(at: *mut c_void, len: usize, kind: u32, protect: u32) -> *mut c_void;
    fn VirtualFree(at: *mut c_void, len: usize, kind: u32) -> i32;
    fn VirtualQuery(at: *const c_void, info: *mut MemoryInfo, len: usize) -> usize;
    fn AddVectoredExceptionHandler(
        first: u32,
        handler: unsafe extern "system" fn(*mut ExceptionPointers) -> i32,
    ) -> *mut c_void;
    fn GetCurrentThreadStackLimits(low: *mut usize, high: *mut usize);
    fn GetCurrentProcess() -> *mut c_void;
    fn TerminateProcess(process: *mut c_void, code: u32) -> i32;
    fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
    fn CloseHandle(handle: *mut c_void) -> i32;
}

unsafe extern "system" fn commit_on_touch(info: *mut ExceptionPointers) -> i32 {
    const SEARCH: i32 = 0;
    const RESUME: i32 = -1;
    unsafe {
        let record = &*(*info).record;
        // an access violation by a read (0) or a write (1), not by execution (8)
        if record.code != 0xC000_0005 || record.count < 2 || record.information[0] > 1 {
            return SEARCH;
        }
        let at = record.information[1];
        let (mut low, mut high) = (0, 0);
        GetCurrentThreadStackLimits(&mut low, &mut high);
        if (low..high).contains(&at) {
            return SEARCH;
        }
        let mut m: MemoryInfo = std::mem::zeroed();
        if VirtualQuery(at as *const c_void, &mut m, size_of::<MemoryInfo>()) == 0
            || m.allocation_protect != PAGE_READWRITE
        {
            return SEARCH;
        }
        if m.state == MEM_COMMIT {
            // another thread committed it between the fault and here
            return if m.protect == PAGE_READWRITE { RESUME } else { SEARCH };
        }
        if m.state != MEM_RESERVE {
            return SEARCH;
        }
        let from = (at / BLOCK * BLOCK).max(m.base);
        let to = (at / BLOCK * BLOCK + BLOCK).min(m.base + m.region_size);
        let got = VirtualAlloc(from as *mut c_void, to - from, MEM_COMMIT, PAGE_READWRITE);
        if got.is_null() { SEARCH } else { RESUME }
    }
}

pub unsafe fn mmap(
    at: *mut c_void,
    len: usize,
    access: c_int,
    _flags: c_int,
    _file: c_int,
    _offset: i64,
) -> *mut c_void {
    static HANDLER: Once = Once::new();
    HANDLER.call_once(|| unsafe {
        AddVectoredExceptionHandler(1, commit_on_touch);
    });
    let protect = if access == PROT_NONE { PAGE_NOACCESS } else { PAGE_READWRITE };
    let p = unsafe { VirtualAlloc(at, len, MEM_RESERVE, protect) };
    if p.is_null() { MAP_FAILED } else { p }
}

pub unsafe fn mprotect(at: *mut c_void, len: usize, _access: c_int) -> c_int {
    let p = unsafe { VirtualAlloc(at, len, MEM_COMMIT, PAGE_READWRITE) };
    if p.is_null() { -1 } else { 0 }
}

pub unsafe fn munmap(at: *mut c_void, _len: usize) -> c_int {
    if unsafe { VirtualFree(at, 0, MEM_RELEASE) } == 0 { -1 } else { 0 }
}

/// Pages that are given back read as zero when they are touched again.
pub unsafe fn madvise(at: *mut c_void, len: usize, _how: c_int) -> c_int {
    if unsafe { VirtualFree(at, len, MEM_DECOMMIT) } == 0 { -1 } else { 0 }
}

pub unsafe fn getrlimit(_of: c_int, to: *mut rlimit) -> c_int {
    unsafe { (*to).rlim_cur = RLIM_INFINITY };
    0
}

pub unsafe fn sysconf(_name: c_int) -> i64 {
    4096
}

pub unsafe fn _exit(code: c_int) -> ! {
    unsafe { TerminateProcess(GetCurrentProcess(), code as u32) };
    std::process::abort()
}

/// Rust aborts by a fast fail on Windows, which no signal handler sees.
pub unsafe fn signal(_sig: c_int, _handler: sighandler_t) -> sighandler_t {
    SIG_DFL
}

pub unsafe fn raise(_sig: c_int) -> c_int {
    std::process::abort()
}

pub unsafe fn write(_to: c_int, from: *const c_void, len: usize) -> isize {
    use std::io::Write as _;
    let bytes = unsafe { std::slice::from_raw_parts(from.cast::<u8>(), len) };
    std::io::stderr().write(bytes).map_or(-1, |n| n as isize)
}

pub unsafe fn tcgetpgrp(_of: c_int) -> pid_t {
    -1
}

pub unsafe fn getpgrp() -> pid_t {
    0
}

pub unsafe fn kill(pid: pid_t, _sig: c_int) -> c_int {
    // PROCESS_QUERY_LIMITED_INFORMATION
    let p = unsafe { OpenProcess(0x1000, 0, pid as u32) };
    if p.is_null() {
        return -1;
    }
    unsafe { CloseHandle(p) };
    0
}
