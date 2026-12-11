"use strict";

(() => {
  const reader = document.querySelector("#print-reader");
  const page = reader.querySelector(".print-page");
  const image = page.querySelector("img");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let active;
  let lift;

  function openPrint(piece) {
    if (reader.open) return;
    const source = piece.querySelector("img");
    const start = piece.getBoundingClientRect();
    active = piece;
    image.src = source.src;
    image.width = source.width;
    image.height = source.height;
    image.alt = piece.getAttribute("aria-label").replace(/^Open the /, "");
    const stock = [...piece.classList].find(name => name.startsWith("print-") && name !== "print-piece");
    page.className = "print-page " + stock;
    page.style.setProperty("--print-ratio", source.width / source.height);
    reader.showModal();
    piece.classList.add("in-reader");
    if (!motion.matches) {
      const end = page.getBoundingClientRect();
      const x = start.x + start.width / 2 - end.x - end.width / 2;
      const y = start.y + start.height / 2 - end.y - end.height / 2;
      const scale = start.width / end.width;
      const angle = getComputedStyle(piece).getPropertyValue("--angle");
      lift = page.animate([
        { transform: `translate(${x}px,${y}px) rotate(${angle}) scale(${scale})` },
        { transform: "none" }
      ], { duration: 240, easing: "cubic-bezier(.2,.75,.25,1)" });
    }
  }

  for (const piece of document.querySelectorAll(".print-piece")) {
    let drag;
    let suppressClick = false;
    piece.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      suppressClick = false;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      piece.setPointerCapture(event.pointerId);
      piece.classList.add("held");
    });
    piece.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      piece.style.setProperty("--drag-x", (event.clientX - drag.x) * .83 + "px");
      piece.style.setProperty("--drag-y", (event.clientY - drag.y) * .83 + "px");
    });
    function finish(event) {
      if (drag?.id !== event.pointerId) return;
      const moved = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 12;
      drag = null;
      if (event.type === "pointerup" && moved) {
        suppressClick = true;
        openPrint(piece);
      }
      piece.classList.remove("held");
      piece.style.removeProperty("--drag-x");
      piece.style.removeProperty("--drag-y");
    }
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      piece.addEventListener(type, finish);
    }
    piece.addEventListener("click", event => {
      if (!suppressClick || event.detail === 0) openPrint(piece);
    });
  }
  reader.querySelector(".print-close").addEventListener("click", () => reader.close());
  reader.addEventListener("click", event => { if (event.target === reader) reader.close(); });
  reader.addEventListener("keydown", event => event.stopPropagation());
  reader.addEventListener("close", () => {
    lift?.cancel();
    active?.classList.remove("in-reader");
    active?.focus({ preventScroll:true });
    active = null;
  });
})();
