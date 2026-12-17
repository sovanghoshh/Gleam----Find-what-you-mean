(() => {
  const existing = document.getElementById("gleam-search-host");
  if (existing) {
    existing.dispatchEvent(new Event("gleam-close"));
    return;
  }
  const host = document.createElement("div");
  host.id = "gleam-search-host";
  host.style.cssText = "position:fixed;top:20px;right:20px;z-index:2147483647";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
:host{all:initial}*{box-sizing:border-box}.dock{width:min(510px,calc(100vw - 40px));max-height:calc(100vh - 40px);overflow:auto;background:#14213D;color:#F4EDE0;border:1px solid #34415B;border-radius:12px;box-shadow:0 18px 55px #080f20aa;font:13px/1.5 system-ui,-apple-system,sans-serif;padding:16px}.top{display:flex;align-items:center;gap:9px;padding-bottom:11px;border-bottom:1px solid #34415B}.brand{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:750;letter-spacing:-.5px;margin-right:auto;color:#F4EDE0}.brand small{display:block;font-size:10px;letter-spacing:.1px;font-weight:450;color:#B9C1D0}.brand img{width:112px;height:70px;object-fit:contain;flex-shrink:0}button{font:inherit;cursor:pointer;border:0;border-radius:6px;background:transparent;color:#F4EDE0;padding:8px 10px}button:hover{background:#1B2A49;color:#FF6B5B}.search{display:flex;align-items:center;gap:8px;border:1px solid #F4EDE0;border-radius:8px;margin-top:14px;padding:6px 7px 6px 12px;background:#F4EDE0}.search:focus-within{outline:2px solid #FF6B5B;outline-offset:2px}input{width:100%;min-width:0;border:0;background:transparent;outline:none;color:#14213D;font:15px system-ui}input::placeholder{color:#59647A}.go{background:#FF6B5B;color:#14213D;font-size:18px;padding:8px 12px}.go:hover{background:#ff8578;color:#14213D}.status{display:flex;align-items:center;gap:6px;margin-top:12px}.label{flex:1;color:#F4EDE0}.nav{background:#1B2A49;color:#F4EDE0;min-width:36px}.detail{margin:9px 0 0;color:#B9C1D0;font-size:11px}.error{color:#ff9b90}button:focus-visible,input:focus-visible{outline:2px solid #FF6B5B;outline-offset:2px}
</style><section class="dock" role="dialog" aria-label="Gleam contextual search"><div class="top"><span class="brand"><img src="${chrome.runtime.getURL("icons/gleam-logo.svg")}" alt=""><span><small>Discover what you remember...</small></span></span><button class="settings" aria-label="Open settings">⚙</button><button class="close" aria-label="Close Gleam">✕</button></div><form class="search"><input aria-label="Find what you mean" placeholder="Describe what you’re trying to find…" maxlength="400"><button class="go" aria-label="Search">↗</button></form><div class="status"><span class="label" aria-live="polite">Forgot the exact words? Gleam finds it anyway.</span><button class="nav prev" aria-label="Previous match">↑</button><button class="nav next" aria-label="Next match">↓</button></div><p class="detail"></p></section>`;
  document.documentElement.append(host);
  const $ = (s) => shadow.querySelector(s),
    input = $("input"),
    label = $(".label"),
    detail = $(".detail");
  let active = 0,
    matches = [],
    generation = 0,
    timer,
    closed = false,
    blocks = [],
    highlightStyle = null;
  function collect() {
    const candidates = [
      ...document.querySelectorAll(
        "p,li,pre,blockquote,h1,h2,h3,h4,td,figcaption",
      ),
    ];
    let size = 0,
      truncated = false;
    const selected = candidates.filter(
      (el) =>
        !el.closest(
          'nav,header,footer,script,style,[contenteditable="true"]',
        ) &&
        el.getClientRects().length &&
        getComputedStyle(el).visibility !== "hidden",
    );
    blocks = [];
    for (const el of selected) {
      if (selected.some((other) => other !== el && el.contains(other)))
        continue;
      const text = el.textContent.trim();
      if (text.length < 12) continue;
      if (text.length > 2200) {
        truncated = true;
        continue;
      }
      if (blocks.length >= 160 || size + text.length > 60000) {
        truncated = true;
        break;
      }
      blocks.push({ id: `b${blocks.length}`, text, el });
      size += text.length;
    }
    detail.textContent = `${blocks.length} readable passages${truncated ? " · some content omitted" : ""} · Search sends page text to Gemini.`;
  }
  function clearHighlights() {
    if (globalThis.CSS?.highlights) {
      CSS.highlights.delete("gleam-matches");
      CSS.highlights.delete("gleam-active");
      CSS.highlights.delete("gleam-sentences");
    }
    highlightStyle?.remove();
    highlightStyle = null;
  }
  function paint() {
    clearHighlights();
    if (!matches.length) return;
    const ranges = [],
      sentences = [];
    let selectedSentence = null;
    matches.forEach((match, i) => {
      const block = blocks.find((b) => b.id === match.id);
      if (!block?.el.isConnected || block.el.textContent.trim() !== block.text)
        return;
      const context = new Range();
      context.selectNodeContents(block.el);
      ranges.push(context);
      const sentence = globalThis.GleamTextRange(
        block.el,
        match.focus,
        block.text,
      );
      if (sentence) {
        sentences.push(sentence);
        if (i === active) selectedSentence = sentence;
      }
    });
    if (globalThis.CSS?.highlights && globalThis.Highlight) {
      highlightStyle = document.createElement("style");
      highlightStyle.textContent =
        "::highlight(gleam-matches){background:#F4EDE0;color:#14213D}::highlight(gleam-sentences){background:#FF6B5B;color:#14213D}::highlight(gleam-active){background:#FF6B5B;color:#14213D}";
      document.documentElement.append(highlightStyle);
      const context = new Highlight(...ranges),
        focus = new Highlight(...sentences),
        selected = new Highlight(
          ...(selectedSentence ? [selectedSentence] : []),
        );
      context.priority = 0;
      focus.priority = 1;
      selected.priority = 2;
      CSS.highlights.set("gleam-matches", context);
      CSS.highlights.set("gleam-sentences", focus);
      CSS.highlights.set("gleam-active", selected);
    }
    blocks
      .find((b) => b.id === matches[active].id)
      ?.el.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "center",
      });
  }
  function update() {
    label.textContent = matches.length
      ? `${active + 1} of ${matches.length} ${matches.length === 1 ? "connection" : "matches"}`
      : "No matching passages found.";
    paint();
  }
  async function search() {
    clearTimeout(timer);
    const current = ++generation;
    collect();
    clearHighlights();
    matches = [];
    active = 0;
    label.classList.remove("error");
    const query = input.value.trim();
    if (query.length < 2) {
      label.textContent = "Describe what you’re looking for.";
      return;
    }
    if (!blocks.length) {
      label.textContent = "No readable paragraphs on this page.";
      return;
    }
    label.textContent = "Finding the thought…";
    try {
      const result = await chrome.runtime.sendMessage({
        type: "GLEAM_SEARCH",
        payload: {
          query,
          blocks: blocks.map(({ id, text }) => ({ id, text })),
        },
      });
      if (closed || current !== generation) return;
      if (!result || result.error)
        throw new Error(result?.error || "Could not complete the search.");
      matches = result.matches.filter((m) => blocks.some((b) => b.id === m.id));
      update();
      detail.textContent += ` · ${result.elapsedMs} ms · Coral marks the key sentence; context stays visible.`;
    } catch (error) {
      if (!closed && current === generation) {
        label.textContent = error.message;
        label.classList.add("error");
      }
    }
  }
  function move(delta) {
    if (matches.length) {
      active = (active + delta + matches.length) % matches.length;
      update();
    }
  }
  function close() {
    closed = true;
    generation++;
    clearTimeout(timer);
    clearHighlights();
    host.remove();
    document.removeEventListener("keydown", key, true);
  }
  function key(event) {
    if (event.key === "Escape") {
      close();
      event.stopPropagation();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "f") {
      event.preventDefault();
      event.stopPropagation();
      input.focus();
      input.select();
    }
  }
  host.addEventListener("gleam-close", close);
  document.addEventListener("keydown", key, true);
  $(".close").onclick = close;
  $(".settings").onclick = () =>
    chrome.runtime.sendMessage({ type: "GLEAM_SETTINGS" });
  $(".prev").onclick = () => move(-1);
  $(".next").onclick = () => move(1);
  $(".search").onsubmit = (event) => {
    event.preventDefault();
    search();
  };
  input.oninput = () => {
    generation++;
    clearTimeout(timer);
    clearHighlights();
    matches = [];
    label.textContent = "…";
    timer = setTimeout(search, 700);
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter" && matches.length) {
      event.preventDefault();
      move(event.shiftKey ? -1 : 1);
    }
  };
  collect();
  input.focus();
})();
