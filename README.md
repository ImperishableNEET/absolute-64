# Absolute 64

> 1996. The competition is still thinking in megabytes.
>
> We eliminated the megabytes.
>
> **Every bit counts.**

Absolute 64 is a fantasy tabletop arcade with a single 64-bit register. The register is its RAM, VRAM, and save memory. The native display is 8 × 8, with one on/off lamp per pixel.

**[Play Absolute 64 in your browser](https://imperishableneet.github.io/absolute-64/).**

For offline play, open [index.html](index.html) in a modern browser. The console and five cartridges run offline with no dependencies.

The emulator defaults to red lamps, matching the fictional hardware. The hue slider also recolors the unlettered Action button. Brightness adjusts the lamps.

| Cartridge | Controls |
| --- | --- |
| Tennis | Use ↑ / ↓ and serve with Z or Space. The Game mode switch selects CPU, 2 Player or Rally. |
| Growing Snake | Use the arrows to steer. Eat the dot and grow to 16 segments. In **Wraparound**, crossing an edge brings the snake out on the opposite side. |
| Block Drop | Use ← / → to move, ↑ to rotate, ↓ to fall faster, and Z or Space to drop. Stack the seven tetrominoes and clear complete rows in the five leftmost columns. The sixth column stays dark. The last two preview the next piece, rotated if needed to fit. The preview reads the generator without spending another bit. Gravity speeds up as you clear rows. **Mini** restores the original smaller pieces and steady gravity. |
| Brick Breaker | Use ← / → to move the paddle. Z or Space launches the ball. Clear all 12 bricks with one to five lives. Mode 1 is **Fixed Wall**. In **Shifting Wall**, each paddle return slides the top brick row right and the bottom row left, wrapping at the ends. |
| Cellular Automaton | Press Z or Space for one generation. Hold it to run. Edit cells in the memory monitor, then press Run to resume. Edges wrap. In **Sparks**, exactly two live neighbors light up a dark cell, and all currently lit cells go dark. |

A button press latches immediately into the same 64-bit register. The 8 Hz clock drives held repeats, ball movement, gravity and music. Escape pauses or resumes the clock. The on-screen buttons also accept mouse and touch input.

Tennis starts in **CPU** mode. Use the upper or lower half of the paddle to aim your return. The CPU moves one row at a time. After two returns it guards the end where you hit the ball, leaving an opening across the court. The ball starts at two LED steps per second and gains a quarter step per second for each point you win. In **2 Player** (first to 15) and **Rally** (cooperative), a hit hands the D-pad to the receiving paddle. Each serve starts at 2.5 steps per second and gains a quarter step every two returns, up to five steps per second. Pass the whole machine to your friend after every hit, or see how many returns you can make solo.

After a point, the LEDs show your score in the upper left and the CPU’s in the lower right until you serve again. In both shared modes, **P1** controls the left paddle and **P2** controls the right. The first ball travels right, so P2 gets the machine first. After a miss, the LEDs show the competitive score or any successful Rally return count for one second, then flash the receiving player’s number before the court reappears. Press Z to serve. Rally reuses the CPU victory tune’s four counter bits to time the display.

Growing Snake shows your final length after the ending beeps. Block Drop shows rows cleared when the stack jams, up to 15. Brick Breaker shows bricks cleared after a miss or a win. The top row shows one dot per remaining life, with a blank row separating the dots from the score. Tap left or right to aim again, or press Z to launch.

> **A NOTE REGARDING NUMERALS**
>
> Due to the advanced display capabilities of the Absolute 64, the appearance of individual numerals may vary according to the cartridge, game mode, current score, and adjacent numerals.
>
> This is normal.

### Operating the apparatus

Tennis comes installed with Power and Sound on, Mode 1 and Difficulty 3. Click a title or drag its icon to the top slot. Pull the installed cartridge out and release to put it away, or push it back in before letting go. If the picture looks peculiar, inspect the gold contacts. Loose matter may shift in transit.

Drag the four switches on the front even with the power off. The lower the difficulty number, the harder the game. It sets the length of both paddles in Tennis, including the CPU’s, speed in Growing Snake, starting speed in Block Drop and starting lives in Brick Breaker. On two-mode cartridges, positions 2 and 3 both select the alternate game. Changing mode or difficulty starts a fresh game. Cellular Automaton is the exception. Mode changes the rule on the next generation, and Difficulty selects a pattern for insertion or Restart without erasing the current board.

The browser remembers the switches and which cartridge is seated, including an empty slot. Reloading boots a fresh game with clean contacts on the seated cartridge. Game state stays in the one register. Pause and single-step are in the memory panel.

Block Drop was inspired by the falling-block puzzle Alexey Pajitnov created in 1984 at the Soviet Academy of Sciences in Moscow. The 5 × 8 pile takes 40 bits. The other 24 hold the piece’s position and rotation, the sequence state, a gravity timer, a row counter, and flags. Standard generates tetrominoes with a seven-bit generator. Mini uses that same field to index a fixed sequence of dominoes, straight and bent triples, and single-square plugs in cartridge ROM. The row counter tops out at 15, and you can keep clearing rows until the stack jams. [Computer History Museum](https://www.computerhistory.org/revolution/computer-games/16/194/811)

### Four independent directions

The 1996 cost sheet calls it “one cross, four surplus calculator switches, zero Nintendo royalties.” Each arm is a separate plastic plunger over a cheap metal snap dome. The middle is fixed to the case. The purchasing department got its cross-shaped pad and avoided buying a license for the rocking mechanism. The player got four little clicks and a dead spot in the middle. [Nintendo’s rocking switch patent](https://patents.google.com/patent/US4687200A/en#claims)

> For best results, lift your thumb completely before selecting another direction.

Cellular Automaton implements John Conway’s Life rules on a wrapping 8 × 8 grid. [Martin Gardner’s 1970 column](https://www.scientificamerican.com/article/mathematical-games-1970-10/)

## Sound

The console has a single buzzer for paddle hits, broken bricks, pickups, and other game events. Tennis plays the opening of Beethoven’s *Für Elise* when a player wins. Brick Breaker plays the opening of Mozart’s *Rondo alla turca* when the last brick breaks. Both excerpts are synthesized one note per clock pulse. [Beethoven-Haus archive](https://www.beethoven.de/en/media/view/5010945952710656/scan/0) and [Mozart’s score](https://www.mutopiaproject.org/ftp/MozartWA/KV331/KV331_3_RondoAllaTurca/KV331_3_RondoAllaTurca-let.pdf)

Each of those cartridges uses four of its register bits to step through a melody in ROM. Growing Snake reuses its turn field for the second note of its two-note ending. Cellular Automaton maps the live-cell count to a pitch on every generation and needs zero audio bits. The browser turns each output into a single short tone. The **Sound** switch mutes that output while the clock keeps running. The plastic still makes noise. The six [handling sounds](assets/foley/SOURCES.md) come from the soundtrack of *Henry Browne, Farmer* (1942).

## 1996 launch campaign

The tabletop case has a raised battery base under the controls. A single-layer tray with access from underneath holds four AA alkaline (LR6) cells, sold separately. The four cells supply a nominal 6 V in series.

The cartridge end label faces the player from the top of its front face. On a shelf, a cartridge in front hides the title behind it. The manual advises storing every cartridge in the front row.

<a href="promotional/Absolute%2064%20-%20Magazine%20Ad%20with%20Display.png"><img src="promotional/Absolute%2064%20-%20Magazine%20Ad%20with%20Display.png" width="245" alt="1996 magazine ad showing Block Drop on the red LEDs and listing Tennis, Growing Snake, Block Drop, Brick Breaker, and Cellular Automaton"></a>
<a href="promotional/Absolute%2064%20-%20Retail%20Preview%20with%20Displays.png"><img src="promotional/Absolute%2064%20-%20Retail%20Preview%20with%20Displays.png" width="245" alt="1996 retail preview with red LED displays for Tennis, Growing Snake, Block Drop, Brick Breaker, and Cellular Automaton"></a>
<a href="promotional/Absolute%2064%20-%20Holiday%20Gift%20Guide.png"><img src="promotional/Absolute%2064%20-%20Holiday%20Gift%20Guide.png" width="245" alt="1996 holiday gift guide ad for the kid who has everything except a ninth byte"></a>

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
