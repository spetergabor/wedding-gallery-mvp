"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const dialog = document.querySelector("dialog");
  let gallery, index, pending, file, start, timeout;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const shareHint = ios ? "Im Teilen-Menü „Bild sichern“ wählen, um es in Fotos zu speichern." : "";
  const types = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", tif: "image/tiff",
    tiff: "image/tiff", webp: "image/webp", heic: "image/heic" };
  const errorTitle = "Dieser Link ist nicht mehr verfügbar.";

  function reset() {
    pending?.abort();
    file = pending = undefined;
    if (dialog.open) dialog.close();
    $("large").removeAttribute("src");
    $("save").disabled = false;
    $("label").textContent = "Dieses Bild speichern";
  }

  function status(title, detail, retry = false) {
    clearTimeout(timeout);
    reset();
    gallery = undefined;
    $("gallery").hidden = true;
    $("status").hidden = false;
    $("notice").textContent = title;
    $("detail").textContent = detail;
    $("counter").textContent = "";
    $("strip").replaceChildren();
    $("photo").removeAttribute("src");
    $("download").removeAttribute("href");
    $("archive").removeAttribute("href");
    $("retry").hidden = !retry;
  }

  function expired() {
    status(errorTitle, "Bitte öffnen Sie den vollständigen Link aus Ihrer E-Mail oder fragen Sie bei irismoment nach einem neuen Link.");
  }

  function show(n) {
    if (!gallery) return;
    reset();
    const count = gallery.images.length;
    index = (n + count) % count;
    const current = gallery.images[index];
    $("counter").textContent = "Bild " + (index + 1) + " von " + count;
    $("photo").alt = "Irisbild " + (index + 1);
    $("photo").src = current.preview;
    $("reload").hidden = true;
    $("download").href = current.original;
    $("download").download = current.filename;
    const size = current.bytes < 1000000 ? Math.ceil(current.bytes / 1000) + " KB" :
      (current.bytes / 1000000).toLocaleString("de-AT", {maximumFractionDigits: 1}) + " MB";
    $("download").textContent = "Original herunterladen · " + size;
    let canShare = false;
    try {
      const sample = new File(["x"], current.filename, { type: types[current.filename.split(".").pop()] });
      canShare = !!navigator.share && !!navigator.canShare?.({ files: [sample] });
    } catch { /* The full resolution download remains available. */ }
    $("save").hidden = !canShare;
    $("hint").textContent = canShare ? shareHint : ios ? "Das Original finden Sie nach dem Download in der App „Dateien“." : "";
    $("download").classList.toggle("primary", !canShare);
    Array.from($("strip").children).forEach((thumb, i) => {
      thumb.setAttribute("aria-pressed", String(i === index));
      if (i === index) $("strip").scrollLeft = thumb.offsetLeft - $("strip").offsetLeft -
        ($("strip").clientWidth - thumb.offsetWidth) / 2;
    });
  }

  async function load() {
    const token = location.hash.slice(1);
    status("Ihre Bilder werden geladen …", "");
    if (!/^[a-f0-9]{64}$/.test(token)) return expired();
    const controller = pending = new AbortController();
    try {
      const response = await fetch("/irisbilder", { method:"POST", cache:"no-store", credentials:"omit",
        headers:{"Content-Type":"application/octet-stream"}, body:token, signal:controller.signal });
      if (controller.signal.aborted) return;
      if (response.status === 404) return expired();
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!data.images?.length) throw new Error();
      gallery = data;
      const until = new Date(data.expiresAt * 1000);
      const duration = until.getTime() - Date.parse(response.headers.get("Date") || new Date().toUTCString());
      if (duration <= 0) return expired();
      timeout = setTimeout(expired, duration);
      $("until").textContent = "Verfügbar bis " + until.toLocaleString("de-AT", {dateStyle:"long",timeStyle:"short"}) + " Uhr";
      $("archive").href = data.archive;
      const single = data.images.length === 1;
      $("prev").hidden = $("next").hidden = $("strip").hidden = single;
      $("archive").hidden = single;
      if (!single) data.images.forEach((item, i) => {
        const button = document.createElement("button");
        button.setAttribute("aria-label", "Bild " + (i + 1) + " öffnen");
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        img.src = item.preview;
        button.append(img);
        button.onclick = () => show(i);
        $("strip").append(button);
      });
      $("status").hidden = true;
      $("gallery").hidden = false;
      show(0);
    } catch {
      if (!controller.signal.aborted) status("Die Galerie konnte nicht geladen werden.",
        "Bitte überprüfen Sie Ihre Internetverbindung. Der ZIP-Link in Ihrer E-Mail ist ebenfalls verfügbar.", true);
    }
  }

  $("save").onclick = async () => {
    if (!gallery) return;
    const item = gallery.images[index];
    const controller = pending = new AbortController();
    $("save").disabled = true;
    try {
      // Only fetch the chosen original. A slow fetch can consume iOS's user
      // activation, so keep the File ready for the next tap if necessary.
      if (!file) {
        $("label").textContent = "Original wird geladen …";
        const response = await fetch(item.original, {signal:controller.signal, credentials:"omit", cache:"no-store"});
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        if (blob.size !== item.bytes) throw new Error();
        file = new File([blob], item.filename, {type: types[item.filename.split(".").pop()]});
      }
      if (!navigator.canShare({files:[file]})) throw new Error();
      $("label").textContent = "Dieses Bild speichern";
      if (navigator.userActivation?.isActive === false) {
        $("label").textContent = "Jetzt speichern";
        return;
      }
      await navigator.share({ files:[file] });
    } catch (error) {
      if (controller.signal.aborted || error.name === "AbortError") return;
      if (file && error.name === "NotAllowedError") {
        $("label").textContent = "Jetzt speichern";
        $("hint").textContent = "Das Bild ist bereit. Tippen Sie erneut oder laden Sie das Original herunter.";
      } else {
        $("hint").textContent = "Bitte laden Sie das Original über den Link herunter.";
        $("save").hidden = true;
        $("download").classList.add("primary");
      }
    } finally {
      if (!controller.signal.aborted) $("save").disabled = false;
    }
  };
  $("photo").onerror = () => { if (gallery) $("reload").hidden = false; };
  $("photo").onload = () => { $("reload").hidden = true; };
  $("reload").onclick = () => show(index);
  $("enlarge").onclick = () => {
    $("large").src = $("photo").src;
    $("large").alt = $("photo").alt;
    dialog.showModal();
  };
  $("close").onclick = () => dialog.close();
  $("prev").onclick = () => show(index - 1);
  $("next").onclick = () => show(index + 1);
  $("retry").onclick = load;
  document.addEventListener("keydown", event => {
    if (!gallery || dialog.open || gallery.images.length < 2) return;
    if (event.key === "ArrowRight") show(index + 1);
    if (event.key === "ArrowLeft") show(index - 1);
  });
  $("enlarge").onpointerdown = e => { start = e.isPrimary ? e.clientX : undefined; };
  $("enlarge").onpointercancel = () => { start = undefined; };
  $("enlarge").onpointerup = e => {
    if (start !== undefined && Math.abs(e.clientX - start) > 40) {
      $("enlarge").addEventListener("click", ev => ev.stopImmediatePropagation(), {capture:true,once:true});
      show(index + (e.clientX > start ? -1 : 1));
    }
    start = undefined;
  };
  window.addEventListener("hashchange", load);
  window.addEventListener("pageshow", e => { if (e.persisted) load(); });
  load();
})();
