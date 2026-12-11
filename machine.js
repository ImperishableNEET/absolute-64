"use strict";

(() => {
  const WORD_BITS = 64;
  const CLOCK_HZ = 8;
  const WORD_MASK = (1n << 64n) - 1n;
  const INPUT = Object.freeze({ up: 1, right: 2, down: 4, left: 8, a: 16, mode: 32, mode3: 64, level: 128 });

  const u64 = value => BigInt.asUintN(WORD_BITS, value);
  const pixel = (x, y) => 1n << BigInt(y * 8 + x);
  const lit = (word, x, y) => Boolean(word & pixel(x, y));
  const population = word => {
    let count = 0;
    for (let remaining = word; remaining; remaining &= remaining - 1n) count++;
    return count;
  };

  function fields(specification) {
    let offset = 0;
    const slots = Object.entries(specification).map(([name, width]) => {
      if (!Number.isInteger(width) || width < 1 || offset + width > WORD_BITS) {
        throw new RangeError(`Invalid width for ${name}`);
      }
      const slot = { name, width, shift: BigInt(offset), mask: (1n << BigInt(width)) - 1n };
      offset += width;
      return slot;
    });
    return Object.freeze({
      bits: offset,
      fields: Object.freeze(slots.map(({ name, width }) => Object.freeze([name, width]))),
      description: slots.map(({ name, width }) => `${name} ${width}`).join(" · ") +
        (offset < WORD_BITS ? ` · unassigned ${WORD_BITS - offset}` : ""),
      pack(values) {
        return slots.reduce((word, { name, mask, shift }) =>
          word | ((BigInt(values[name] ?? 0) & mask) << shift), 0n);
      },
      unpack(word) {
        return Object.fromEntries(slots.map(({ name, mask, shift }) =>
          [name, Number((word >> shift) & mask)]));
      }
    });
  }

  // The cartridge is an external, read-only circuit. The register is the only
  // latch and is the sole value carried from one clock pulse to the next.
  function createMachine() {
    let register = 0n;
    return Object.freeze({
      get word() { return register; },
      reset() { register = 0n; },
      boot(rom) { register = u64(rom.boot); },
      restart(rom) { register = u64(rom.restart?.(register) ?? rom.boot); },
      invert() { register ^= WORD_MASK; },
      flipBit(index) {
        if (!Number.isInteger(index) || index < 0 || index >= WORD_BITS) {
          throw new RangeError("Bit index must be between 0 and 63");
        }
        register ^= 1n << BigInt(index);
      },
      clock(rom, held = 0, pressed = 0) {
        if (rom) register = u64(rom.next(register, held & 1023, pressed & 63));
      },
      // A button edge can latch controls without pulsing the oscillator.
      press(rom, input) {
        if (rom) register = u64(rom.next(register, input & 1023, input & 31, false));
      },
      video(rom) { return rom ? u64(rom.video(register)) : register; }
    });
  }

  globalThis.A64 = Object.freeze({ WORD_BITS, CLOCK_HZ, WORD_MASK, INPUT, u64, pixel, lit, population, fields, createMachine });
})();
