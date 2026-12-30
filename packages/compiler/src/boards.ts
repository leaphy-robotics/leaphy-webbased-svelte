interface CommonBoard {
	/** The variant in the Arduino core: which pins it has */
	variant: string;
	defines: string[];
	/** Bytes that are left for a program */
	flash: number;
	ram: number;
}

export interface AvrBoard extends CommonBoard {
	toolchain: "avr";
	/** What avr-libc calls the chip */
	chip: string;
	/** Header of the chip in avr-libc */
	chipHeader: string;
	/** Core of the chip, as GCC calls it */
	architecture: string;
	/** Parts of 64 KB that the flash has */
	flashSegments: number;
	/** Address where the RAM starts */
	dataStart: string;
}

export interface XtensaBoard extends CommonBoard {
	toolchain: "xtensa";
	/** How the SDK is built for the flash and PSRAM of this board */
	memoryType: string;
}

/** Everything the compiler has to know about a board, it doesn't know any itself */
export type Board = AvrBoard | XtensaBoard;
export type ToolchainName = Board["toolchain"];
