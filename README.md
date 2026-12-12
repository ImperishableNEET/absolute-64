# Absolute 64

**Absolute 64 is a browser-based emulator for a tabletop arcade machine that never existed.** Its fictional manufacturer, Torment Nexus, LLC, took the 1990s bit wars a little too seriously. In 1996, it built a 64-bit console with exactly 64 bits of writable memory in the entire machine.

In the fictional development history, Torment Nexus, LLC was the independent second-party studio behind *Theseus*, the planned flagship for the N32. When the console was cancelled, the studio kept its early Field Station 32 development kits. Its programmers used EVERYBIT on their in-house Unix and DOS tool disks in 1995 to write the Absolute 64 launch cartridges. The eight-byte tabletop machine reached stores for the 1996 holiday season. [Field Station 32](https://github.com/ImperishableNEET/field-station-32)

[**Play in your browser**](https://imperishableneet.github.io/absolute-64/) · [Controls and game modes](PLAYING.md) · [Cartridge source](cartridges.js)

<p align="center">
<a href="promotional/Absolute%2064%20-%201996%20Mail%20Order%20Catalog.png"><img src="promotional/Absolute%2064%20-%201996%20Mail%20Order%20Catalog.png" width="97%" alt="Holiday catalog featuring Growing Snake and the five launch cartridges"></a>
</p>

<p align="center">
<a href="promotional/Absolute%2064%20-%201996%20Hotshot%20Magazine%20Ad.png"><img src="promotional/Absolute%2064%20-%201996%20Hotshot%20Magazine%20Ad.png" width="35%" alt="Think fast, Hotshot. Brick Breaker magazine ad"></a>
<a href="promotional/Absolute%2064%20-%201996%20Tennis%20Magazine%20Ad.png"><img src="promotional/Absolute%2064%20-%201996%20Tennis%20Magazine%20Ad.png" width="62%" alt="Everybody wants a turn. Tennis Rally magazine ad"></a>
</p>

<p align="center"><em>Torment Nexus, LLC &middot; Holiday 1996 print campaign</em></p>

To play offline, download and extract the repository, then open [index.html](index.html). All five cartridges run locally without a build step or server.

## Machine model

The emulator models a synchronous state machine. Its only writable storage is one unsigned 64-bit register. That register serves as RAM, video memory and, for as long as the register retains its value, save memory.

| Component | Specification |
| --- | --- |
| State | One 64-bit word, implemented with JavaScript `BigInt` |
| Clock | 8 Hz, with immediate input transitions on button presses |
| Display | 8 × 8 red LEDs, one bit per lamp |
| Input | Four independent direction switches, one action button, three mode positions and five difficulty settings |
| Audio | One monophonic buzzer |
| Cartridge | Read-only boot word, lookup tables and logic for state transitions and output |

[The machine core](machine.js) masks each write to 64 bits. A cartridge supplies functions that compute the next word and the display from the signals available to it.

```text
next word = ROM.next(word, held inputs, pressed inputs, clock pulse)
display   = ROM.video(word)
```

There is no instruction stream, program counter or separate framebuffer. JavaScript can use temporary values while evaluating a transition. Anything the game needs to remember afterward must fit in the word, including timers, random seeds and the position in a tune.

**Try it in the memory monitor.** Start Tennis, pause it and select **View raw RAM**. The LEDs now show the paddle coordinates, scores and other fields as bits. Switch back to see the court encoded by that same word. Ejecting the cartridge leaves the word on display, with bit 0 at the upper left and bit 63 at the lower right.

## Cartridge memory budgets

| Cartridge | Bits assigned | Free | Encoding |
| --- | ---: | ---: | --- |
| Tennis | 44 | 20 | Two 4-bit scores go up to 15. Rally borrows the victory tune counter to time the handoff cue. |
| Growing Snake | 64 | 0 | A 6-bit head position and fifteen 2-bit directions reconstruct a snake up to 16 segments long. |
| Block Drop | 64 | 0 | The 5 × 8 pile occupies 40 bits. The next-piece preview reads the generator without advancing it. |
| Brick Breaker | 38 | 26 | Two 6-bit masks store the brick rows. Shifting Wall rotates them in opposite directions on each return. |
| Cellular Automaton | 64 | 0 | Each cell occupies one bit. The live-cell count determines the pitch without a sound counter. |

Block Drop saves a bit by packing the column and gravity timer together. Five columns and six timer positions give 30 combinations, which fit in five bits as `x + 5 * timer`. Storing the two fields separately would take six bits.

## Browser frontend

[![Absolute 64 emulator with Tennis ready to serve, all five cartridges, the 64-bit memory monitor, and the open Tennis instruction leaflet below the machine](docs/emulator.png)](https://imperishableneet.github.io/absolute-64/)

The frontend is **skeuomorphic and diegetic**. You operate the simulated hardware directly. Drag a cartridge into the slot, slide the switches on the case and press the molded controls. In two-player Tennis, the D-pad controls whichever paddle is receiving the ball. The operating instructions advise passing the entire machine after each hit.

The browser handles the physical simulation, including light spilling onto the bezel, dusty cartridge contacts, [mechanical sounds](assets/foley/SOURCES.md) and folded paper manuals. It remembers the installed cartridge and switch positions across reloads. Reloading boots a fresh game. The memory monitor, single-step control and display tuning sit outside the simulated console.

Run the test suite with `node --test test.js`.

## Design influences

The starting point was the **1990s console wars**. What if a toy company took “64-bit” as a specification for the entire machine? The magazine ads borrow the sales pitch of Sega’s Blast Processing and Atari’s “Do the Math.” The claim behind **Octabyte Surge Processing** is quite literal. One transfer moves all of RAM.

- **Coleco’s [1982 Pac-Man tabletop](https://adamarchive.org/archive/Media/Coleco%20-%20Company%20Reports/Coleco%20Industries%2C%20Inc.%201982%20Annual%20Report.pdf#page=21)** gave the cabinet its scale. It should look like a miniature arcade machine a kid could pick up and pass across the kitchen table.
- **Tiger Electronics** inspired the ambition of the packaging and the ingenuity required to convey an entire sport with a handful of lights and a buzzer.
- **The Angry Video Game Nerd** helped shape the hardware annoyances. The cartridge labels are perfectly legible during play. Put the cartridges in a row on a shelf and you can read exactly one.
- **Ashens’ Pop Station reviews** informed the gap between the glossy advertising and the folded instruction sheet. The people who wrote “Think fast, Hotshot” have apparently never met the people who wrote “It is unnecessary to blow by mouth.”
- **Tim and Eric’s Cinco products** inspired the two-player interface. Both players need the D-pad. There’s only one. The manual calmly explains how to transfer possession of the machine while the ball is in flight.
