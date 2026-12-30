#!/bin/sh
# Unpacks GCC with its math libraries and makes it buildable with a current clang
set -eux
cd /work
tar xf /sources/gcc-7.3.0.tar.xz
cd gcc-7.3.0
for lib in gmp-6.1.2 mpfr-3.1.6 mpc-1.0.3; do
	tar xf /sources/$lib.tar.*
	ln -s $lib "${lib%%-*}"
done

# These are older than WebAssembly, use the ones of binutils
for dir in . gmp mpfr mpc; do
	cp ../binutils-2.40/config.sub ../binutils-2.40/config.guess $dir/
done

# safe-ctype.h breaks toupper() and friends for the C++ headers that come after it
sed -i 's|^#include "safe-ctype.h"|#ifdef __cplusplus\n#include <algorithm>\n#include <locale>\n#include <map>\n#include <memory>\n#include <string>\n#include <vector>\n#endif\n&|' gcc/system.h
