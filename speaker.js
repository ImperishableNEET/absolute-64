"use strict";

(() => {
  function createSpeaker() {
    let enabled = true;
    let context;
    let filter;
    let voice;

    function unlock() {
      const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!enabled || !Audio) return;
      if (!context) {
        try {
          context = new Audio();
        } catch {
          return;
        }
        const highpass = context.createBiquadFilter();
        highpass.type = "highpass";
        highpass.frequency.value = 330;
        highpass.Q.value = .65;
        filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 2700;
        filter.Q.value = .75;
        filter.connect(highpass).connect(context.destination);
      }
      if (context.state !== "running") void context.resume().catch(() => {});
    }

    function stop() {
      if (!voice) return;
      const { oscillator, envelope } = voice;
      voice = undefined;
      envelope.disconnect();
      oscillator.stop(context.currentTime);
    }

    // The output stage rings for one clock interval at most. There is no
    // melody queue or note index here, just a copy of the current output note.
    function play(note) {
      if (!enabled || context?.state !== "running" || !Number.isFinite(note)) return;
      stop();
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const output = { oscillator, envelope };
      voice = output;
      const time = context.currentTime + .004;
      oscillator.type = "square";
      oscillator.frequency.setValueAtTime(440 * 2 ** ((note - 69) / 12), time);
      envelope.gain.setValueAtTime(0, time);
      envelope.gain.linearRampToValueAtTime(.075, time + .003);
      envelope.gain.exponentialRampToValueAtTime(.026, time + .076);
      envelope.gain.linearRampToValueAtTime(0, time + .096);
      oscillator.connect(envelope).connect(filter);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
        if (voice === output) voice = undefined;
      };
      oscillator.start(time);
      oscillator.stop(time + .098);
    }

    return Object.freeze({
      get enabled() { return enabled; },
      setEnabled(value) {
        enabled = value;
        if (enabled) unlock();
        else stop();
      },
      unlock,
      play,
      stop
    });
  }

  globalThis.A64Speaker = Object.freeze({ createSpeaker });
})();
