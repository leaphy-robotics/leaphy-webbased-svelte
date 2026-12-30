# Builds the parts of xtensa-esp-elf-gcc that a browser needs as WebAssembly, from
# the sources of Espressif. The versions are those of PlatformIO's espressif32@8.0.0.
#
# On ARM (Apple Silicon) use 4.0.10-arm64, the default is very slow there
ARG EMSDK=4.0.10
FROM emscripten/emsdk:${EMSDK} AS base
RUN apt-get update -qq && apt-get install -y -qq bison flex texinfo xz-utils file m4 g++ make > /dev/null
WORKDIR /work
ADD --checksum=sha256:99ed1b3a8bc8d517f781c10414045ffa1aadc7f83201e324d864a930e9ccbed2 https://codeload.github.com/espressif/xtensa-overlays/tar.gz/ef3bd5ed567e363e714d32402e73f2be99f03cfe /sources/overlays.tar.gz
RUN mkdir overlays && tar xzf /sources/overlays.tar.gz -C overlays --strip-components=1
COPY link-flags patch-sources.sh /work/
# Emscripten has this one, but configure does not find it
ENV ac_cv_func_psignal=yes

FROM base AS binutils-source
ADD --checksum=sha256:a2ecd29ce6f80ab36981883b3106279984cda6767caa636bf487cf5e64c04758 https://codeload.github.com/espressif/binutils-gdb/tar.gz/refs/tags/esp-2.43.1_20260121 /sources/binutils.tar.gz
RUN mkdir binutils && tar xzf /sources/binutils.tar.gz -C binutils --strip-components=1 && sh patch-sources.sh

# GCC tries out the assembler and linker while it is configured, to see what they
# support. That needs ones that run here.
FROM binutils-source AS native-binutils
WORKDIR /work/build
RUN CFLAGS="-O1 -w" ../binutils/configure --target=xtensa-esp-elf --prefix=/native \
	--disable-nls --disable-gdb --disable-gdbserver --disable-sim --disable-gprof --disable-gprofng \
	--disable-plugins --disable-werror --without-zstd MAKEINFO=true
RUN make -j4 MAKEINFO=true all-gas all-ld all-binutils && make MAKEINFO=true install-gas install-ld install-binutils

FROM binutils-source AS binutils
WORKDIR /work/build
RUN CFLAGS="-Os -w" CXXFLAGS="-Os -w" emconfigure ../binutils/configure \
	--host=wasm32-unknown-emscripten --build=$(gcc -dumpmachine) --target=xtensa-esp-elf \
	--disable-nls --disable-gdb --disable-gdbserver --disable-sim --disable-gprof --disable-gprofng \
	--disable-plugins --disable-werror --without-zstd MAKEINFO=true CC_FOR_BUILD=gcc
RUN emmake make -j2 MAKEINFO=true all-gas all-ld all-binutils
RUN rm -f gas/as-new* ld/ld-new* binutils/objcopy binutils/objcopy.wasm \
	&& emmake make -C gas MAKEINFO=true LDFLAGS="$(cat /work/link-flags)" as-new \
	&& emmake make -C ld MAKEINFO=true LDFLAGS="$(cat /work/link-flags)" ld-new \
	&& emmake make -C binutils MAKEINFO=true LDFLAGS="$(cat /work/link-flags)" objcopy

FROM base AS gcc
ADD --checksum=sha256:a1047d04f01cc21e6fe372d2e82092dab8bb89516e071ab2abae7a7f7202edd7 https://codeload.github.com/espressif/gcc/tar.gz/refs/tags/esp-14.2.0_20260121 /sources/gcc.tar.gz
ADD --checksum=sha256:fd4829912cddd12f84181c3451cc752be224643e87fac497b69edddadc49b4f2 https://ftp.gnu.org/gnu/gmp/gmp-6.2.1.tar.xz /sources/gmp.tar
ADD --checksum=sha256:0c98a3f1732ff6ca4ea690552079da9c597872d30e96ec28414ee23c95558a7f https://ftp.gnu.org/gnu/mpfr/mpfr-4.1.0.tar.xz /sources/mpfr.tar
ADD --checksum=sha256:17503d2c395dfcf106b622dc142683c1199431d095367c6aacba6eec30340459 https://ftp.gnu.org/gnu/mpc/mpc-1.2.1.tar.gz /sources/mpc.tar
RUN for source in gcc.tar.gz gmp.tar mpfr.tar mpc.tar; do \
		mkdir ${source%%.*} && tar xf /sources/$source -C ${source%%.*} --strip-components=1; \
	done && sh patch-sources.sh
COPY --from=native-binutils /native /native
ENV gcc_cv_as=/native/bin/xtensa-esp-elf-as gcc_cv_ld=/native/bin/xtensa-esp-elf-ld \
	gcc_cv_nm=/native/bin/xtensa-esp-elf-nm gcc_cv_objdump=/native/bin/xtensa-esp-elf-objdump \
	gcc_cv_readelf=/native/bin/xtensa-esp-elf-readelf
WORKDIR /work/build
RUN CFLAGS="-Os -w" CXXFLAGS="-Os -w" emconfigure ../gcc/configure \
	--host=wasm32-unknown-emscripten --build=$(gcc -dumpmachine) --target=xtensa-esp-elf \
	--enable-languages=c,c++ --with-newlib --enable-threads=posix --disable-__cxa_atexit --without-long-double-128 \
	--enable-checking=release --with-gnu-as --with-gnu-ld \
	--disable-nls --disable-libssp --disable-shared --disable-plugin --disable-lto --disable-bootstrap \
	--disable-libcc1 --disable-host-shared --disable-assembly --without-isl --without-zstd \
	MAKEINFO=true CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++
RUN emmake make -j3 MAKEINFO=true all-gmp && emmake make -j3 MAKEINFO=true all-mpfr && emmake make -j3 MAKEINFO=true all-mpc
RUN emmake make -j3 MAKEINFO=true all-libiberty all-libcpp all-libcody all-libdecnumber all-libbacktrace all-zlib \
	all-build-libiberty all-build-libcpp
# GCC wants position independent versions, but for WebAssembly there is no difference
RUN for lib in libiberty/libiberty libbacktrace/.libs/libbacktrace; do \
		mkdir -p $(dirname $lib)/pic && cp $lib.a $(dirname $lib)/pic/; \
	done
RUN emmake make MAKEINFO=true configure-gcc
RUN emmake make -C gcc -j4 MAKEINFO=true CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++ cc1 cc1plus LDFLAGS="$(cat /work/link-flags)"

FROM scratch
COPY --from=binutils /work/build/gas/as-new /as.mjs
COPY --from=binutils /work/build/gas/as-new.wasm /as.wasm
COPY --from=binutils /work/build/ld/ld-new /ld.mjs
COPY --from=binutils /work/build/ld/ld-new.wasm /ld.wasm
COPY --from=binutils /work/build/binutils/objcopy /objcopy.mjs
COPY --from=binutils /work/build/binutils/objcopy.wasm /objcopy.wasm
COPY --from=gcc /work/build/gcc/cc1 /cc1.mjs
COPY --from=gcc /work/build/gcc/cc1.wasm /cc1.wasm
COPY --from=gcc /work/build/gcc/cc1plus /cc1plus.mjs
COPY --from=gcc /work/build/gcc/cc1plus.wasm /cc1plus.wasm
