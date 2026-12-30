# Compiler objects

The Arduino cores of our boards, and the libraries that our blocks use, compiled for
`@leaphy-robotics/compiler`.

## Updating a library

1. Change its version in `packages/blocks/src/generators/arduino/dependencies.ts`.
2. Run `pnpm build:objects` in the root of the repository.

That updates `libraries.lock.json` and `assets/`, commit both. Only what changed is
compiled again. When something fails, `assets/` stays as it was. A test fails when they
don't match `dependencies.ts`.

Run the same command after a change in `src/boards.ts`, in the flags of the compiler or
in its toolchains.

Everything it downloads has a pinned version and checksum, except TeachableAudio: that is
only in the registry of PlatformIO, so the first build needs `pio` to install it.

## What is in assets/

| Folder | Loaded |
| --- | --- |
| `objects/<board>/core`, `headers/<core>` | When a board is connected |
| `headers/libraries/<library>`, `objects/<board>/<library>` | When a program uses that library |
| `remainder/<board>` | When a program needs a part of the ESP32 SDK that is rarely used |

## License

The libraries in `libraries.lock.json` and the Arduino cores have their own licenses.
