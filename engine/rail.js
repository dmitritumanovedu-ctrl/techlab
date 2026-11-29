// TechLab · боковое меню, которое сворачивается в узкую полосу значков (☰ / «).
// Работает на страницах с .ad-app/.ad-side (панель администратора, кабинет учителя, стол учителя).
// Выбор запоминается на этом компьютере.
(function () {
  var KEY = "techlab_rail";
  function init() {
    var appEl = document.querySelector(".ad-app"), side = document.querySelector(".ad-side");
    if (!appEl || !side || side.dataset.rail) return;
    side.dataset.rail = "1";
    // значок (первый символ-эмодзи) и подпись — отдельно, чтобы в узком режиме подпись встала под значок
    side.querySelectorAll(".ad-nav a").forEach(function (a) {
      if (a.querySelector(".ri")) return;
      var tn = a.firstChild; if (!tn || tn.nodeType !== 3) return;
      var m = tn.nodeValue.match(/^\s*([^\sA-Za-zА-Яа-яЁё0-9]+)\s*(.*)$/);
      if (!m) return;
      var ic = document.createElement("em"); ic.className = "ri"; ic.textContent = m[1];
      var lb = document.createElement("span"); lb.className = "rl"; lb.textContent = m[2];
      var sh = document.createElement("span"); sh.className = "rs"; sh.textContent = a.dataset.short || m[2].split(/[\s·]/)[0];
      a.title = m[2].replace(/\s*↗$/, "");
      a.replaceChild(lb, tn); a.insertBefore(ic, lb); a.insertBefore(sh, lb.nextSibling);
    });
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "rail-tog";
    var brand = side.querySelector(".ad-brand");
    if (brand && brand.parentNode === side) side.insertBefore(btn, brand); else side.prepend(btn);
    function apply(mini) {
      appEl.classList.toggle("mini", mini);
      btn.textContent = mini ? "☰" : "«";
      btn.setAttribute("aria-label", mini ? "Раскрыть меню" : "Свернуть меню");
      btn.title = mini ? "Раскрыть меню" : "Свернуть меню";
      try { localStorage.setItem(KEY, mini ? "mini" : "wide"); } catch (e) {}
    }
    var start = false; try { start = localStorage.getItem(KEY) === "mini"; } catch (e) {}
    apply(start);
    btn.onclick = function () { apply(!appEl.classList.contains("mini")); };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  // меню может появиться позже (после входа) — проверим ещё раз
  setTimeout(init, 1500);
})();
