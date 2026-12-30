# Puts the project's own bun and Rust (.toolchain, not in git) on PATH when they are there; without
# it, the scripts use the machine's. This machine has no C linker, so zig stands in for `cc`.
T="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.toolchain"
if [ -d "$T" ]; then
  export RUSTUP_HOME="$T/rustup" CARGO_HOME="$T/cargo" ZIG_GLOBAL_CACHE_DIR="$T/zigcache" ZIG_LOCAL_CACHE_DIR="$T/zigcache"
  export PATH="$T:$T/shim:$T/cargo/bin:$PATH" CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER="$T/shim/cc"
fi
