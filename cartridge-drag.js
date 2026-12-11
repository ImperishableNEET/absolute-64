"use strict";

(() => {
  const rack = document.querySelector("#slots");
  const cabinet = document.querySelector(".cabinet");
  const mouth = document.createElement("div");
  mouth.className = "slot-mouth";
  mouth.title = "Pull to eject. Slide back into the slot to reinsert.";
  cabinet.append(mouth);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let drag;
  let suppressClick = false;

  for (const button of rack.querySelectorAll(".cart")) {
    button.title = "Click to insert, or drag the icon to the cartridge slot.";
  }

  function lift(button, width) {
    const flight = document.createElement("div");
    flight.className = "cart-flight";
    flight.dataset.cartridge = button.dataset.cartridge;
    flight.setAttribute("aria-hidden", "true");
    flight.style.width = width + "px";
    const photo = cabinet.querySelector(".cabinet-art-loaded");
    flight.style.setProperty("--shell-photo", 'url("' + photo.getAttribute("src") + '")');
    const label = document.querySelector("#cartridge-slot").cloneNode(true);
    label.hidden = false;
    label.removeAttribute("id");
    for (const child of label.querySelectorAll("[id]")) child.removeAttribute("id");
    label.querySelector("canvas").getContext("2d").drawImage(button.querySelector("canvas"), 0, 0);
    const title = label.querySelector(".cartridge-title span");
    title.textContent = button.querySelector("strong").textContent;
    flight.append(label);
    document.body.append(flight);
    const scale = Math.min(1, title.parentElement.clientWidth / title.offsetWidth);
    title.style.setProperty("--title-scale", scale);
    return flight;
  }

  function catches(slot, x, y) {
    if (drag.pulling) {
      // A short tug already disconnects the cartridge. Catch it again only on
      // the return stroke so a release just above the slot still ejects it.
      const travel = Math.hypot(x - drag.startX, y - drag.startY);
      drag.furthest = Math.max(drag.furthest, travel);
      return travel < drag.furthest - 6 && x >= slot.left - 10 && x <= slot.right + 10 &&
        y >= slot.top - 8 && y <= slot.bottom + 8;
    }
    const reach = Math.max(32, slot.height);
    return x >= slot.left - reach && x <= slot.right + reach &&
      y >= slot.top - reach && y <= slot.bottom + reach;
  }

  function pose(x, y, angle) {
    return `translate3d(${x}px,${y}px,0) translate(-50%, -11%) rotate(${angle}deg)`;
  }

  function follow(now) {
    const dt = Math.min(40, now - drag.lastFrame);
    drag.lastFrame = now;
    let slot = mouth.getBoundingClientRect();
    // On a phone the rack can be a full screen below the slot.
    if (!drag.pulling && drag.y < 65 && slot.top < 30) {
      window.scrollBy(0, -Math.min(30 - slot.top, dt * (65 - drag.y) / 55));
      slot = mouth.getBoundingClientRect();
    }
    const near = catches(slot, drag.x, drag.y);
    mouth.classList.toggle("accepting", near);
    const leaving = drag.pulling && !near && !reducedMotion.matches && now - drag.liftedAt < 125;
    const targetX = near || leaving ? slot.left + slot.width / 2 : drag.x;
    let targetY = drag.y - drag.offset;
    if (near) targetY = slot.top - slot.height * .24;
    if (leaving) targetY = slot.top - slot.height * 1.2;
    // Exponential damping stays consistent across different refresh rates.
    const weight = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 48);
    const lean = near || reducedMotion.matches ? 0 : Math.max(-8, Math.min(8, (drag.cx - targetX) / 9));
    drag.cx += (targetX - drag.cx) * weight;
    drag.cy += (targetY - drag.cy) * weight;
    drag.angle += (lean - drag.angle) * weight;
    drag.flight.style.transform = pose(drag.cx, drag.cy, drag.angle);
    if (near || leaving) {
      const lip = slot.bottom - drag.cy + drag.height * .11;
      drag.flight.style.clipPath = `inset(0 0 calc(100% - ${lip}px) 0)`;
    } else drag.flight.style.clipPath = "";
    drag.frame = requestAnimationFrame(follow);
  }

  function finish(insert, cancelled = false) {
    const item = drag;
    drag = null;
    if (item.grip.hasPointerCapture(item.id)) item.grip.releasePointerCapture(item.id);
    if (!item.flight) return;
    delete item.flight.dataset.pointer;
    cancelAnimationFrame(item.frame);
    item.button.classList.remove("in-hand");
    mouth.classList.remove("accepting");
    if (!insert) {
      if (!cancelled) globalThis.A64Foley?.play("away");
      return item.flight.remove();
    }
    // Insert through the normal input path while audio still has user activation.
    item.button.dataset.dragInsert = "true";
    try {
      item.button.click();
    } finally {
      delete item.button.dataset.dragInsert;
    }
    if (reducedMotion.matches) return item.flight.remove();
    const slot = mouth.getBoundingClientRect();
    const x = slot.left + slot.width / 2;
    const y = slot.top + slot.height / 2;
    const seat = (dx, depth, tilt) => ({
      transform: pose(x + dx, y - depth, tilt),
      clipPath: `inset(0 0 calc(85.1% - ${depth}px) 0)`
    });
    // Brief resistance at the contacts, a crooked catch, then the final push.
    const animation = item.flight.animate([
      seat(-2, slot.height * .74, -1.3), seat(1, 7, .65),
      seat(-1, 10, -.45), seat(0, 0, 0)
    ], { duration: 180, easing: "ease-out" });
    animation.finished.finally(() => item.flight.remove());
  }

  function start(event) {
    const pulling = event.currentTarget === mouth;
    const button = pulling ? rack.querySelector('.cart[aria-pressed="true"]') : event.target.closest(".cart");
    if (!button || drag || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const grip = pulling ? mouth : button;
    grip.setPointerCapture(event.pointerId);
    drag = { button, grip, pulling, id: event.pointerId, cx: event.clientX, cy: event.clientY, angle: 0,
      startX: event.clientX, startY: event.clientY, furthest: 0,
      offset: event.pointerType === "touch" ? 42 : 0 };
  }
  rack.addEventListener("pointerdown", start);
  mouth.addEventListener("pointerdown", start);
  window.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.flight) {
      if (drag.pulling) drag.furthest = Math.max(drag.furthest, Math.hypot(drag.x - drag.startX, drag.y - drag.startY));
      return;
    }
    if (Math.hypot(drag.x - drag.cx, drag.y - drag.cy) < 7) return;
    suppressClick = true;
    drag.button.classList.add("in-hand");
    const slot = mouth.getBoundingClientRect();
    drag.flight = lift(drag.button, slot.width / .486);
    if (drag.pulling) {
      drag.cx = slot.left + slot.width / 2;
      drag.cy = slot.top + slot.height / 2;
      document.querySelector("#eject").click();
    }
    drag.flight.dataset.pointer = String(event.pointerId);
    drag.height = drag.flight.offsetHeight;
    drag.lastFrame = performance.now();
    drag.liftedAt = drag.lastFrame;
    follow(drag.lastFrame);
  });
  window.addEventListener("pointerup", event => {
    if (drag?.id === event.pointerId) finish(catches(mouth.getBoundingClientRect(), event.clientX, event.clientY));
  });
  // A captured pointer may synthesize a click even after a failed drop.
  rack.addEventListener("click", event => {
    if (suppressClick && event.detail) event.stopImmediatePropagation();
  }, true);
  for (const name of ["lostpointercapture", "pointercancel"]) {
    window.addEventListener(name, event => {
      if (drag?.id === event.pointerId) finish(false, true);
    });
  }
  window.addEventListener("blur", () => { if (drag) finish(false, true); });
  window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !drag) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressClick = true;
    finish(false, true);
  }, true);
})();
