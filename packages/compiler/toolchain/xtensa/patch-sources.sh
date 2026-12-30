#!/bin/sh
# Normally the compiler loads the details of a chip from a plugin (.so), which
# WebAssembly can't do. This builds those of the ESP32-S3 in instead.
set -eux
cd /work
overlay=overlays/xtensa_esp32s3
for tool in gcc binutils; do
	[ -d $tool ] || continue
	# The overlay replaces values of the default configuration, but doesn't have the
	# newer ones: so put it after the defaults, before the end of the include guard
	config=$tool/include/xtensa-config.h
	sed -i '/^#endif.*XTENSA_CONFIG_H/d' $config
	sed -e '/^#ifndef XTENSA_CONFIG_H/d' -e '/^#define XTENSA_CONFIG_H/d' -e '/^#endif.*XTENSA_CONFIG_H/d' \
		$overlay/$tool/include/xtensa-config.h >> $config
	echo '#endif /* !XTENSA_CONFIG_H */' >> $config
done
if [ -d binutils ]; then
	cp $overlay/binutils/bfd/xtensa-modules.c binutils/bfd/
fi
if [ -d gcc ]; then
	for lib in gmp mpfr mpc; do mv $lib gcc/$lib; done
	for dir in gmp mpfr mpc; do cp gcc/config.sub gcc/config.guess gcc/$dir/; done
fi
