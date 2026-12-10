# Absolute 64

> 1996. The competition is still thinking in megabytes.
>
> We eliminated the megabytes.
>
> **Every bit counts.**

Absolute 64 is a fantasy game console with a single 64-bit register. The register is its RAM, VRAM, and save memory. The native display is 8 × 8, with two colors.

Open [index.html](index.html) in a modern browser. The console and four cartridges run offline with no dependencies.

| Cartridge | Controls |
| --- | --- |
| Pong | Player 1 uses ↑ / ↓. Player 2 uses W / S. Z or Space serves. First to 15 wins. |
| Snake | Use the arrows to steer. Eat the dot and grow to 16 segments. |
| Breakout | Use ← / → to move the paddle. Z or Space launches the ball. Clear all 12 bricks in three lives. |
| Conway’s Game of Life | Press Z or Space for one generation. Hold it to run. Edit cells in the memory monitor, then press Run to resume. Edges wrap. |

Escape pauses or resumes the clock. The on-screen buttons also accept mouse and touch input.

## 1996 launch campaign

<a href="promotional/Absolute%2064%20-%20Magazine%20Ad%20with%20Display.png"><img src="promotional/Absolute%2064%20-%20Magazine%20Ad%20with%20Display.png" width="290" alt="1996 magazine ad with Pong on a CRT, 64-bit processing, and a $199.99 price"></a>
<a href="promotional/Absolute%2064%20-%20Retail%20Preview%20with%20Displays.png"><img src="promotional/Absolute%2064%20-%20Retail%20Preview%20with%20Displays.png" width="290" alt="1996 retail preview with the native 8 by 8 displays for Pong, Snake, Breakout, and Conway’s Game of Life"></a>

## Entire system memory

The memory panel exposes all 64 bits in screen order. **View raw RAM** maps bit 0 to the top-left pixel and bit 63 to the bottom-right pixel. A selected cartridge can instead map those same bits to its own 8 × 8 image. Toggle a bit, invert all 64 bits, or factory-reset them to zero. These operations pause the clock so the new word can be inspected.

The front-panel power switch blanks the display and stops the clock. The same register is retained for the current browser session. Ejecting a cartridge exposes its last word on the display. Inserting or restarting a cartridge loads its boot word into the register.

## Cartridge interface

`machine.js` latches one unsigned 64-bit value. `cartridges.js` supplies read-only boot words, transition functions, and combinational video functions.

```text
next register  = ROM.next(current register, controller lines)
video pixels   = ROM.video(current register)
```

There is no separate framebuffer or program counter in the machine. Cartridges use fixed logic for each clock pulse. If a game needs a timer, direction queue, pseudorandom generator, or game-over flag, that state must fit in the same register. The browser drives the clock and samples the controller buttons. Canvas displays the signal for the player, and cartridge code can only read the input pins and the current word.

Run the machine and cartridge checks with `node --test test.js`.
