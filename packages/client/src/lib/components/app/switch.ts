/**
 * Keeps the off state of a small switch readable: a solid grey track instead of a faint one.
 * Written against bits-ui's data-state so it holds whatever the base switch does.
 */
export const switchClass =
	"data-[state=unchecked]:bg-muted-foreground! data-[state=checked]:bg-primary [&[data-state=checked]>[data-slot=switch-thumb]]:translate-x-[calc(100%_-_4px)]";
