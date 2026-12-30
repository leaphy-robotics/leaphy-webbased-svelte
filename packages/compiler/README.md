# Compiler

Compiles Arduino sketches and libraries in the browser, without a server. It runs the
real GCC, built as WebAssembly. It knows nothing about Easybloqs: the compiled Arduino
cores come from a separate set of objects, like `@leaphy-robotics/compiler-objects`.

```ts
import { createCompiler, LibraryIndex } from "@leaphy-robotics/compiler";
import { objects } from "@leaphy-robotics/compiler-objects";

const compiler = createCompiler(objects, { getIndex });
const target = { board: "arduino:avr:nano", libraries: ["Servo@1.2.2"] };
const { hex } = await compiler.compile({ ...target, sketch });
```

- `compile` returns `hex` (Intel HEX) for an AVR board, or `sketch` (a firmware image in
  base64) for an ESP32. It rejects with a `CompileError` when the code has a mistake.
- `prepare` loads what a target needs ahead of time. After that it also works offline.
- `install` downloads and compiles libraries, and reports its progress.
- `getIndex` gives the `LibraryIndex` of the Arduino library registry. It is only called
  for a library that is not in the objects and not installed yet.

`@leaphy-robotics/compiler/node` has the same compiler for Node.

| Processor | Compiler |
| --- | --- |
| AVR | avr-gcc 7.3 |
| ESP32-S3 | Espressif's GCC 14.2 |

## How it works

`ArduinoCompiler` finds out which files are needed. The compiling itself happens in a
worker, in `src/compiler.ts`: `cc1plus` and `as` compile the sketch, and then

- **AVR** (`src/avr.ts`): finds the objects that the sketch uses, lets `lto1` optimize
  all of that together, and makes the program with `ld` and `objcopy`.
- **ESP32** (`src/xtensa.ts`): `ld` links the sketch with the SDK, and
  `src/firmware.ts` makes an image of that, like esptool does.

**Libraries** that are not in the objects come from the Arduino library registry. Their
checksum is verified, a few workers compile them, and the result is kept in IndexedDB.
It is compiled again when `version` of the board changes.

**The remainder** of an SDK is what the core and most libraries don't use. It is only
loaded when a header or function turns out to be in there.

## Building the toolchains

`tools/` is generated, but is in git so nobody needs to build it. After a change in
`toolchain/`, run `pnpm build` (needs Docker), and then build the objects again.

## License

The WebAssembly files are GCC and binutils (GPL-3.0-or-later). The Dockerfiles in
`toolchain/` have the links to the sources and how they are built, the scripts next to
them the changes.
