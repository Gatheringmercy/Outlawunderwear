/* Outlaw Underwear — customer-service chat widget.
   Vanilla JS, no framework, no external dependencies. Talks to
   /api/chat (same site). The widget never touches prices, products,
   or checkout code — it only reads and writes its own DOM nodes. */
(function () {
  "use strict";

  var EMAIL = "gatheringmercy@proton.me";
  var API_URL = "/api/chat";
  var MAX_HISTORY = 6;

  var QUICK = [
    "What sizes do you carry?",
    "How discreet is shipping?",
    "Do you ship to my state?",
    "What is the Christmas Collection?",
  ];

  var history = []; // [{role, content}] sent with each request
  var busy = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function addMsg(role, text) {
    var log = document.getElementById("ou-chat-log");
    if (!log) return;
    var m = el("div", "ou-msg " + role, text);
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }

  function showTyping() {
    return addMsg("bot typing", "Typing…");
  }

  function send(text) {
    if (busy) return;
    var message = String(text || "").trim();
    if (!message) return;
    addMsg("user", message);
    history.push({ role: "user", content: message.slice(0, 500) });
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);

    var input = document.getElementById("ou-chat-input");
    var sendBtn = document.querySelector(".ou-chat-send");
    if (input) input.value = "";
    busy = true;
    if (sendBtn) sendBtn.disabled = true;
    var typing = showTyping();

    fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message, history: history.slice(0, -1) }),
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (typing) typing.remove();
        if (d && d.reply) {
          addMsg("bot", d.reply);
          history.push({ role: "assistant", content: String(d.reply).slice(0, 500) });
          if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
        } else {
          addMsg("bot", "Chat is not available right now. Please email us at "
            + EMAIL + " and a real person will help you.");
        }
      })
      .catch(function () {
        if (typing) typing.remove();
        addMsg("bot", "Sorry — I couldn't reach the chat just now. Please email us at "
          + EMAIL + " and a real person will help you.");
      })
      .finally(function () {
        busy = false;
        if (sendBtn) sendBtn.disabled = false;
        if (input) input.focus();
      });
  }

  function build() {
    if (document.getElementById("ou-chat-btn")) return; // already built

    var btn = el("button", null);
    btn.id = "ou-chat-btn";
    btn.type = "button";
    btn.setAttribute("aria-label", "Chat with us");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"'
      + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
      + '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7'
      + ' 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8'
      + ' 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'
      + '</svg><span>Chat</span>';

    var panel = el("div", null);
    panel.id = "ou-chat-panel";

    var head = el("div", "ou-chat-head");
    head.innerHTML = "<strong>Outlaw Underwear — Help</strong>"
      + "<p>I'm an AI helper, not a person. I can answer questions about"
      + " products, sizes, and shipping. For orders or returns, email us.</p>"
      + '<button type="button" class="ou-chat-close" aria-label="Close chat">&times;</button>';

    var log = el("div", null);
    log.id = "ou-chat-log";

    var chips = el("div", "ou-chips");
    QUICK.forEach(function (q) {
      var c = el("button", "ou-chip", q);
      c.type = "button";
      c.addEventListener("click", function () { send(q); });
      chips.appendChild(c);
    });

    var form = el("form", "ou-chat-form");
    form.innerHTML = '<input id="ou-chat-input" type="text" maxlength="500"'
      + ' placeholder="Ask about a product, size, or shipping…" autocomplete="off">'
      + '<button type="submit" class="ou-chat-send">Send</button>';

    var foot = el("div", "ou-chat-foot",
      "AI assistant — not a person. Questions about an order? Email " + EMAIL + ".");

    panel.appendChild(head);
    panel.appendChild(log);
    panel.appendChild(chips);
    panel.appendChild(form);
    panel.appendChild(foot);
    document.body.appendChild(panel);
    document.body.appendChild(btn);

    btn.addEventListener("click", function () {
      panel.classList.toggle("open");
      if (panel.classList.contains("open")) {
        var input = document.getElementById("ou-chat-input");
        if (input) input.focus();
        if (!log.children.length) {
          addMsg("bot", "Hi! I'm the Outlaw Underwear helper. Ask me about"
            + " products, sizes, or shipping — or tap a suggestion below.");
        }
      }
    });
    head.querySelector(".ou-chat-close").addEventListener("click", function () {
      panel.classList.remove("open");
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      send(document.getElementById("ou-chat-input").value);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
