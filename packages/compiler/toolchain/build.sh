#!/bin/sh
# Builds the WebAssembly toolchains into tools/. Takes a while and needs Docker, but is
# only needed when a toolchain itself changes. Usage: build.sh [avr] [xtensa]
set -eu
cd "$(dirname "$0")"
case "$(uname -m)" in
	arm64 | aarch64) emsdk=4.0.10-arm64 ;;
	*) emsdk=4.0.10 ;;
esac
[ $# -gt 0 ] || set -- avr xtensa
for name in "$@"; do
	docker build --build-arg EMSDK=$emsdk --output "dist/$name" "$name"

	tools=../tools/$name
	mkdir -p "$tools"
	# Projects that check their JavaScript don't have to check generated files
	for file in "dist/$name"/*.mjs; do
		{ echo "// @ts-nocheck"; cat "$file"; } >"$tools/$(basename "$file")"
	done
	[ ! -d "dist/$name/ldscripts" ] || cp "dist/$name"/ldscripts/* "$tools"
	# Compressed, because that is how browsers download them
	for file in "dist/$name"/*.wasm; do
		gzip -9nc "$file" >"$tools/$(basename "$file" .wasm).bin"
	done
done
