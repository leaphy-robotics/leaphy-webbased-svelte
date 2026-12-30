# Builds the parts of avr-gcc that a browser needs (cc1plus, lto1, as, ld and
# objcopy) as WebAssembly, from the official GNU sources.
#
# The version of GCC is the one PlatformIO and the Arduino IDE use for AVR.
# On ARM (Apple Silicon) use 4.0.10-arm64, the default is very slow there
ARG EMSDK=4.0.10
FROM emscripten/emsdk:${EMSDK} AS base
RUN apt-get update -qq && apt-get install -y -qq bison flex texinfo xz-utils file m4 g++ make > /dev/null
WORKDIR /work
ADD --checksum=sha256:0f8a4c272d7f17f369ded10a4aca28b8e304828e95526da482b0ccc4dfc9d8e1 https://ftp.gnu.org/gnu/binutils/binutils-2.40.tar.xz /sources/
RUN tar xf /sources/binutils-2.40.tar.xz
COPY link-flags /work/link-flags
# Emscripten has this one, but configure does not find it
ENV ac_cv_func_psignal=yes

# GCC tries out the assembler and linker while it is configured, to see what they
# support. That needs ones that run here.
FROM base AS native-binutils
WORKDIR /work/build
RUN CFLAGS="-O1 -w" ../binutils-2.40/configure --target=avr --prefix=/native \
	--disable-nls --disable-gdb --disable-gdbserver --disable-sim --disable-gprof --disable-gprofng \
	--disable-plugins --disable-werror --without-zstd MAKEINFO=true
RUN make -j4 MAKEINFO=true all-gas all-ld all-binutils && make MAKEINFO=true install-gas install-ld install-binutils

FROM base AS binutils
WORKDIR /work/build
RUN CFLAGS="-Os -w" CXXFLAGS="-Os -w" emconfigure ../binutils-2.40/configure \
	--host=wasm32-unknown-emscripten --build=$(gcc -dumpmachine) --target=avr \
	--disable-nls --disable-gdb --disable-gdbserver --disable-sim --disable-gprof --disable-gprofng \
	--disable-plugins --disable-werror --without-zstd MAKEINFO=true CC_FOR_BUILD=gcc
RUN emmake make -j2 MAKEINFO=true all-gas all-ld all-binutils
RUN rm -f gas/as-new* ld/ld-new* binutils/objcopy binutils/objcopy.wasm \
	&& emmake make -C gas MAKEINFO=true LDFLAGS="$(cat /work/link-flags)" as-new \
	&& emmake make -C ld MAKEINFO=true LDFLAGS="$(cat /work/link-flags)" ld-new \
	&& emmake make -C binutils MAKEINFO=true LDFLAGS="$(cat /work/link-flags)" objcopy

FROM base AS gcc
ADD --checksum=sha256:832ca6ae04636adbb430e865a1451adf6979ab44ca1c8374f61fba65645ce15c https://ftp.gnu.org/gnu/gcc/gcc-7.3.0/gcc-7.3.0.tar.xz /sources/
ADD --checksum=sha256:87b565e89a9a684fe4ebeeddb8399dce2599f9c9049854ca8c0dfbdea0e21912 https://ftp.gnu.org/gnu/gmp/gmp-6.1.2.tar.xz /sources/
ADD --checksum=sha256:7a62ac1a04408614fccdc506e4844b10cf0ad2c2b1677097f8f35d3a1344a950 https://ftp.gnu.org/gnu/mpfr/mpfr-3.1.6.tar.xz /sources/
ADD --checksum=sha256:617decc6ea09889fb08ede330917a00b16809b8db88c29c31bfbb49cbf88ecc3 https://ftp.gnu.org/gnu/mpc/mpc-1.0.3.tar.gz /sources/
COPY patch-gcc.sh /work/
RUN sh patch-gcc.sh
COPY --from=native-binutils /native /native
ENV gcc_cv_as=/native/bin/avr-as gcc_cv_ld=/native/bin/avr-ld gcc_cv_nm=/native/bin/avr-nm \
	gcc_cv_objdump=/native/bin/avr-objdump gcc_cv_readelf=/native/bin/avr-readelf
WORKDIR /work/build
RUN CFLAGS="-Os -w" CXXFLAGS="-Os -w -std=gnu++14" emconfigure ../gcc-7.3.0/configure \
	--host=wasm32-unknown-emscripten --build=$(gcc -dumpmachine) --target=avr \
	--enable-languages=c,c++,lto --enable-fixed-point --with-dwarf2 --with-gnu-as --with-gnu-ld \
	--disable-nls --disable-libssp --disable-shared --disable-plugin --disable-bootstrap --disable-libcc1 \
	--disable-host-shared --disable-assembly --disable-threads --without-isl \
	MAKEINFO=true CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++ \
	CFLAGS_FOR_BUILD="-O1 -w" CXXFLAGS_FOR_BUILD="-O1 -w -std=gnu++14 -fpermissive"
RUN emmake make -j3 MAKEINFO=true all-gmp && emmake make -j3 MAKEINFO=true all-mpfr && emmake make -j3 MAKEINFO=true all-mpc
RUN emmake make -j3 MAKEINFO=true all-libiberty all-libcpp all-libdecnumber all-libbacktrace all-zlib \
	all-build-libiberty all-build-libcpp
# Objects with only LTO data need a linker plugin according to GCC. We don't use one:
# src/avr.ts gives these objects to lto1 itself.
RUN emmake make MAKEINFO=true configure-gcc \
	&& sed -i 's/^#define HAVE_LTO_PLUGIN [0-9]/#define HAVE_LTO_PLUGIN 2/' gcc/auto-host.h \
	&& grep '^#define HAVE_LTO_PLUGIN 2' gcc/auto-host.h
RUN emmake make -C gcc -j4 MAKEINFO=true CXX_FOR_BUILD="g++ -std=gnu++14 -fpermissive -w" cc1 cc1plus lto1 LDFLAGS="$(cat /work/link-flags)"

FROM scratch
COPY --from=binutils /work/build/gas/as-new /as.mjs
COPY --from=binutils /work/build/gas/as-new.wasm /as.wasm
COPY --from=binutils /work/build/ld/ld-new /ld.mjs
COPY --from=binutils /work/build/ld/ld-new.wasm /ld.wasm
COPY --from=binutils /work/build/ld/ldscripts/avr5.xn /work/build/ld/ldscripts/avr6.xn /ldscripts/
COPY --from=binutils /work/build/binutils/objcopy /objcopy.mjs
COPY --from=binutils /work/build/binutils/objcopy.wasm /objcopy.wasm
COPY --from=gcc /work/build/gcc/cc1 /cc1.mjs
COPY --from=gcc /work/build/gcc/cc1.wasm /cc1.wasm
COPY --from=gcc /work/build/gcc/cc1plus /cc1plus.mjs
COPY --from=gcc /work/build/gcc/cc1plus.wasm /cc1plus.wasm
COPY --from=gcc /work/build/gcc/lto1 /lto1.mjs
COPY --from=gcc /work/build/gcc/lto1.wasm /lto1.wasm
