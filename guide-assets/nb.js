/* ============================================================
   RAG Field Guide — interactive notebook engine
   Cells are authored as:
     <div class="cell" data-label="cell 01 · install">
       <script type="text/x-code"># python code…</script>
       <script type="text/x-output">output lines…</script>
     </div>
   Output line syntax:
     #ok: line        → green line
     #err: line       → red line
     @@score Label|0.85 → animated score bar
   ============================================================ */
(function () {
  "use strict";

  /* ---------- tiny python/bash highlighter ---------- */
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  var TOKEN_RE = new RegExp(
    [
      '("""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\')',                    // 1 triple string
      '("(?:[^"\\\\\\n]|\\\\.)*"|\'(?:[^\'\\\\\\n]|\\\\.)*\')',      // 2 string
      "(#[^\\n]*)",                                                   // 3 comment
      "(^![^\\n]*)",                                                  // 4 shell magic
      "(@[A-Za-z_][\\w.]*)",                                          // 5 decorator
      "\\b(def|class)(\\s+)([A-Za-z_]\\w*)",                          // 6,7,8 def/class + name
      "\\b(return|if|else|elif|for|while|in|not|and|or|import|from|as|with|try|except|finally|raise|pass|break|continue|lambda|yield|None|True|False|await|async|global|del|is|assert)\\b", // 9 keyword
      "\\b(self|print|len|range|str|int|float|list|dict|tuple|set|open|min|max|enumerate|zip|type|isinstance|super|await)\\b", // 10 builtin
      "\\b(\\d+\\.?\\d*)\\b"                                          // 11 number
    ].join("|"),
    "gm"
  );
  function hl(code) {
    var out = "", last = 0, m;
    var s = esc(code);
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(s)) !== null) {
      out += s.slice(last, m.index);
      if (m[1]) out += '<span class="tok-s">' + m[1] + "</span>";
      else if (m[2]) out += '<span class="tok-s">' + m[2] + "</span>";
      else if (m[3]) out += '<span class="tok-c">' + m[3] + "</span>";
      else if (m[4]) out += '<span class="tok-m">' + m[4] + "</span>";
      else if (m[5]) out += '<span class="tok-b">' + m[5] + "</span>";
      else if (m[6]) out += '<span class="tok-k">' + m[6] + "</span>" + m[7] + '<span class="tok-f">' + m[8] + "</span>";
      else if (m[9]) out += '<span class="tok-k">' + m[9] + "</span>";
      else if (m[10]) out += '<span class="tok-b">' + m[10] + "</span>";
      else if (m[11]) out += '<span class="tok-n">' + m[11] + "</span>";
      last = m.index + m[0].length;
    }
    out += s.slice(last);
    return out;
  }

  /* ---------- build cells ---------- */
  var cellSeq = 0;
  function buildCell(cell) {
    cellSeq++;
    var codeEl = cell.querySelector('script[type="text/x-code"]');
    var outEl = cell.querySelector('script[type="text/x-output"]');
    var code = codeEl ? dedent(codeEl.textContent) : "";
    var outText = outEl ? dedent(outEl.textContent) : "";
    var label = cell.dataset.label || "cell " + String(cellSeq).padStart(2, "0");

    var head = document.createElement("div");
    head.className = "cell-head";
    head.innerHTML =
      '<span class="lamp r"></span><span class="lamp y"></span><span class="lamp g"></span>' +
      '<span class="clabel">' + esc(label) + "</span>" +
      '<button class="cbtn copy" type="button">copy</button>' +
      '<button class="cbtn run" type="button">▶ run</button>';

    var pre = document.createElement("pre");
    pre.className = "code";
    pre.innerHTML = hl(code.trim());

    var out = document.createElement("div");
    out.className = "cellout";

    cell.appendChild(head);
    cell.appendChild(pre);
    cell.appendChild(out);

    var runBtn = head.querySelector(".run");
    var copyBtn = head.querySelector(".copy");
    copyBtn.addEventListener("click", function () {
      navigator.clipboard && navigator.clipboard.writeText(code.trim());
      copyBtn.textContent = "copied!";
      setTimeout(function () { copyBtn.textContent = "copy"; }, 1200);
    });

    var running = false;
    function run() {
      if (running) return Promise.resolve();
      running = true;
      runBtn.classList.add("busy");
      runBtn.textContent = "⟳ running";
      out.innerHTML = "";
      out.classList.add("on");
      var spin = document.createElement("div");
      spin.className = "ol in runningdots";
      spin.textContent = "executing";
      out.appendChild(spin);

      var lines = outText.replace(/^\n+|\n+$/g, "").split("\n");
      return new Promise(function (resolve) {
        setTimeout(function () {
          out.removeChild(spin);
          var i = 0;
          (function next() {
            if (i >= lines.length) {
              runBtn.classList.remove("busy");
              runBtn.textContent = "✓ done";
              setTimeout(function () { runBtn.textContent = "▶ run"; running = false; }, 1400);
              resolve();
              return;
            }
            var raw = lines[i++];
            var node = renderLine(raw);
            out.appendChild(node.el);
            requestAnimationFrame(function () {
              requestAnimationFrame(function () {
                node.el.classList.add("in");
                if (node.fill) node.fill();
              });
            });
            setTimeout(next, raw.trim() === "" ? 30 : 85);
          })();
        }, 650);
      });
    }
    runBtn.addEventListener("click", run);
    cell._run = run;
  }

  function renderLine(raw) {
    // score bar: @@score Label|0.85
    var m = raw.match(/^@@score\s+(.+?)\|([\d.]+)\s*$/);
    if (m) {
      var el = document.createElement("div");
      el.className = "scorebar ol";
      var v = parseFloat(m[2]);
      el.innerHTML =
        '<span class="sn">' + esc(m[1]) + "</span>" +
        '<span class="sb"><i></i></span>' +
        '<span class="sv">' + v.toFixed(2) + "</span>";
      return {
        el: el,
        fill: function () {
          setTimeout(function () {
            el.querySelector("i").style.width = Math.min(100, v * 100) + "%";
          }, 60);
        }
      };
    }
    var div = document.createElement("div");
    div.className = "ol";
    var txt = raw;
    if (txt.indexOf("#ok: ") === 0) { div.classList.add("ok"); txt = txt.slice(5); }
    else if (txt.indexOf("#err: ") === 0) { div.classList.add("err"); txt = txt.slice(6); }
    if (txt.trim() === "") { div.innerHTML = "&nbsp;"; }
    else div.textContent = txt;
    return { el: div };
  }

  function dedent(s) {
    var lines = s.replace(/\t/g, "    ").split("\n");
    while (lines.length && lines[0].trim() === "") lines.shift();
    while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
    var ind = Infinity;
    lines.forEach(function (l) {
      if (l.trim() === "") return;
      var w = l.match(/^ */)[0].length;
      if (w < ind) ind = w;
    });
    if (!isFinite(ind)) ind = 0;
    return lines.map(function (l) { return l.slice(ind); }).join("\n");
  }

  /* ---------- init on DOM ready ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    var cells = Array.prototype.slice.call(document.querySelectorAll(".cell"));
    cells.forEach(buildCell);

    /* run-all */
    var runAll = document.getElementById("runAll");
    if (runAll) {
      runAll.addEventListener("click", function () {
        runAll.disabled = true;
        var orig = runAll.textContent;
        runAll.textContent = "⟳ running all cells…";
        (function seq(i) {
          if (i >= cells.length) {
            runAll.textContent = "✓ all cells executed";
            setTimeout(function () { runAll.textContent = orig; runAll.disabled = false; }, 2000);
            return;
          }
          cells[i].scrollIntoView({ behavior: "smooth", block: "center" });
          cells[i]._run().then(function () { setTimeout(function () { seq(i + 1); }, 350); });
        })(0);
      });
    }

    /* reveal on scroll */
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.1 });
    document.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });

    /* progress rail */
    var railLinks = Array.prototype.slice.call(document.querySelectorAll(".rail a[href^='#']"));
    if (railLinks.length) {
      var map = {};
      railLinks.forEach(function (a) { map[a.getAttribute("href").slice(1)] = a; });
      var so = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            railLinks.forEach(function (a) { a.classList.remove("on"); });
            var a = map[e.target.id];
            if (a) a.classList.add("on");
          }
        });
      }, { rootMargin: "-20% 0px -65% 0px" });
      document.querySelectorAll(".step[id]").forEach(function (s) { so.observe(s); });
    }
  });
})();
