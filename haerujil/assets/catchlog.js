/* =========================================================
   해루질 올인원 — 조과 기록장
   ========================================================= */
(function () {
  "use strict";

  var D = window.HJ_DATA;
  var KEY = "hj.catches";
  var editingId = null;
  var filter = "all";      /* 어종 칩 필터 */
  var tagFilter = "all";   /* 구분 칩 필터: all | haerujil | fishing */

  /* 기록 구분 태그. 태그가 없는 예전 기록은 해루질 기록으로 취급합니다. */
  function tagOf(x) { return x && x.tag === "fishing" ? "fishing" : "haerujil"; }
  function tagLabel(t) { return t === "fishing" ? "🎣 낚시" : "🌊 해루질"; }

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function saveAll(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { HJ.toast("저장 공간이 부족합니다.", true); }
  }

  function todayISO() {
    var d = new Date();
    var utc = d.getTime() + d.getTimezoneOffset() * 60000;
    var k = new Date(utc + 9 * 3600000);
    return k.getFullYear() + "-" + String(k.getMonth() + 1).padStart(2, "0") + "-" + String(k.getDate()).padStart(2, "0");
  }

  /* ---------------- sheet ---------------- */
  function openSheet(prefill) {
    var sheet = $("#catchSheet");
    if (!sheet) return;
    var list = load();
    editingId = prefill && prefill.id ? prefill.id : null;
    var item = editingId ? list.find(function (x) { return x.id === editingId; }) : null;

    fillSpecies();
    var curTag = (window.HJ && HJ.state && HJ.state.mode === "fishing") ? "fishing" : "haerujil";
    var tag = item ? tagOf(item) : ((prefill && prefill.tag === "fishing") ? "fishing" : (prefill && prefill.tag === "haerujil" ? "haerujil" : curTag));
    var tagSel = $("#cTag");
    if (tagSel) tagSel.value = tag;
    $("#catchSheetTitle").textContent = item ? "조과 수정" : "통합 조과 일지 · 기록";
    $("#cId").value = item ? item.id : "";
    $("#cDate").value = item ? item.date : (prefill && prefill.date) || todayISO();
    $("#cSpot").value = item ? item.spot : (prefill && prefill.spot) || currentSpotLabel();
    setSelectValue($("#cSpecies"), item ? item.species : (tag === "fishing" ? "감성돔" : "낙지"));
    $("#cCount").value = item ? item.count : 1;
    $("#cSize").value = item && item.size ? item.size : "";
    $("#cMethod").value = item ? item.method || "" : "";
    $("#cTide").value = item ? item.tide || "" : (prefill && prefill.tide) || currentTideLabel();
    $("#cNote").value = item ? item.note || "" : "";
    renderCondPreview();
    sheet.hidden = false;
    document.body.style.overflow = "hidden";
    /* 안드로이드 뒤로가기로 시트가 먼저 닫히도록 히스토리 기록 */
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("catchSheet", closeSheet);
    setTimeout(function () { $("#cCount").focus(); }, 80);
  }

  function closeSheet(fromPop) {
    var sheet = $("#catchSheet");
    if (sheet) sheet.hidden = true;
    document.body.style.overflow = "";
    editingId = null;
    if (fromPop !== true && window.HJ && HJ.modalClosed) HJ.modalClosed("catchSheet");
  }

  function currentSpotLabel() {
    var st = window.HJ && HJ.state;
    if (!st) return "";
    return st.spot.name + (st.spot.area ? " · " + st.spot.area : "");
  }

  function currentTideLabel() {
    var st = window.HJ && HJ.state;
    if (st && st.model && st.model.tideClass) return st.model.tideClass.label;
    return "";
  }

  function currentCond() {
    var st = window.HJ && HJ.state;
    if (!st || !st.model) return null;
    var s = st.model.summary;
    return {
      tmin: s.tmin, tmax: s.tmax, wind: s.windAvg, windMax: s.windMax,
      wave: s.waveMax, sst: s.sst, press: s.press, tide: st.model.tideClass.label
    };
  }

  function renderCondPreview() {
    var el = $("#catchCondPreview");
    if (!el) return;
    var c = currentCond();
    if (!c) { el.textContent = "저장 시 바다 조건은 자동으로 함께 기록됩니다."; return; }
    el.textContent = "저장될 조건 · " + (c.tide || "-") + " · 기온 " + fmt(c.tmin) + "~" + fmt(c.tmax) + "°C · " +
      "수온 " + (c.sst !== null ? c.sst.toFixed(1) : "-") + "°C · 파고 " + fmt(c.wave, 1) + "m · 풍속 " + fmt(c.wind, 1) + "m/s";
  }

  function fmt(v, d) {
    if (v === null || v === undefined || !isFinite(v)) return "-";
    return Number(v).toFixed(d || 0);
  }

  function setSelectValue(sel, v) {
    if (!sel || !v) return;
    var exists = Array.prototype.some.call(sel.options, function (o) { return o.value === v; });
    if (!exists) {
      var o = document.createElement("option");
      o.value = v; o.textContent = v;
      sel.appendChild(o);
    }
    sel.value = v;
  }

  function fillSpecies() {
    var sel = $("#cSpecies");
    if (!sel || sel.options.length) return;
    sel.innerHTML = D.SPECIES.map(function (s) {
      return '<option value="' + s + '">' + s + "</option>";
    }).join("");
  }

  /* ---------------- submit ---------------- */
  function submit(e) {
    e.preventDefault();
    var item = {
      id: editingId || "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      tag: $("#cTag") ? $("#cTag").value : "haerujil",
      date: $("#cDate").value || todayISO(),
      spot: $("#cSpot").value.trim() || currentSpotLabel(),
      species: $("#cSpecies").value,
      count: Math.max(1, Number($("#cCount").value) || 1),
      size: $("#cSize").value ? Number($("#cSize").value) : null,
      method: $("#cMethod").value.trim(),
      tide: $("#cTide").value.trim(),
      note: $("#cNote").value.trim(),
      cond: currentCond(),
      lat: window.HJ ? HJ.state.spot.lat : null,
      lon: window.HJ ? HJ.state.spot.lon : null,
      savedAt: new Date().toISOString()
    };

    var list = load();
    if (editingId) {
      var i = list.findIndex(function (x) { return x.id === editingId; });
      if (i >= 0) list[i] = item; else list.unshift(item);
    } else {
      list.unshift(item);
    }
    saveAll(list);
    closeSheet();
    render();
    HJ.toast(editingId ? "수정했습니다." : "조과를 기록했습니다.");
  }

  /* ---------------- render ---------------- */
  function render() {
    var all = load();
    renderStats(all);
    renderFilters(all);
    renderList(all);
    renderTop(all);
    var c = $("#catchCount");
    if (c) c.textContent = "총 " + all.length + "건 · " + all.reduce(function (a, x) { return a + (x.count || 0); }, 0) + "마리";
    var dl = $("#spotNames");
    if (dl) {
      var names = {};
      all.forEach(function (x) { if (x.spot) names[x.spot] = 1; });
      D.SPOTS.forEach(function (s) { names[s.name + " · " + s.area] = 1; });
      dl.innerHTML = Object.keys(names).map(function (n) { return '<option value="' + n.replace(/"/g, "") + '">'; }).join("");
    }
  }

  function renderStats(all) {
    var box = $("#catchStats");
    if (!box) return;
    var month = todayISO().slice(0, 7);
    var monthItems = all.filter(function (x) { return (x.date || "").indexOf(month) === 0; });
    var speciesCount = {};
    all.forEach(function (x) { speciesCount[x.species] = (speciesCount[x.species] || 0) + (x.count || 0); });
    var top = Object.keys(speciesCount).sort(function (a, b) { return speciesCount[b] - speciesCount[a]; })[0];

    box.innerHTML =
      stat("총 조과", all.reduce(function (a, x) { return a + (x.count || 0); }, 0) + "마리", all.length + "회") +
      stat("이번 달", monthItems.reduce(function (a, x) { return a + (x.count || 0); }, 0) + "마리", monthItems.length + "회") +
      stat("최다 어종", top || "-", top ? speciesCount[top] + "마리" : "기록 없음");
  }

  function stat(label, value, sub) {
    return '<div class="catch-stat"><span>' + label + "</span><b>" + value + '</b><span class="small">' + sub + "</span></div>";
  }

  function renderFilters(all) {
    /* 구분 칩: 전체 | 해루질 | 낚시 */
    var counts = { all: all.length, haerujil: 0, fishing: 0 };
    all.forEach(function (x) { counts[tagOf(x)]++; });
    var tagBox = $("#catchTagFilters");
    if (tagBox) {
      var tagChips = [
        ["all", "전체 " + counts.all],
        ["haerujil", "🌊 해루질 " + counts.haerujil],
        ["fishing", "🎣 낚시 " + counts.fishing]
      ].map(function (c) {
        return '<button class="chip' + (tagFilter === c[0] ? " is-active" : "") + '" data-tf="' + c[0] + '">' + c[1] + "</button>";
      });
      tagBox.innerHTML = tagChips.join("");
      $$("#catchTagFilters .chip").forEach(function (b) {
        b.onclick = function () { tagFilter = b.dataset.tf; filter = "all"; render(); };
      });
    }

    /* 어종 칩: 지금 구분 필터에 보이는 기록의 어종만 */
    var box = $("#catchFilters");
    if (!box) return;
    var subset = all.filter(function (x) { return tagFilter === "all" || tagOf(x) === tagFilter; });
    var species = {};
    subset.forEach(function (x) { species[x.species] = 1; });
    var keys = Object.keys(species).slice(0, 12);
    if (filter !== "all" && !species[filter]) filter = "all";
    var chips = ['<button class="chip' + (filter === "all" ? " is-active" : "") + '" data-f="all">전체 어종 ' + subset.length + "</button>"];
    keys.forEach(function (k) {
      chips.push('<button class="chip' + (filter === k ? " is-active" : "") + '" data-f="' + k + '">' + k + "</button>");
    });
    box.innerHTML = chips.join("");
    $$("#catchFilters .chip").forEach(function (b) {
      b.onclick = function () { filter = b.dataset.f; render(); };
    });
  }

  function renderList(all) {
    var box = $("#catchList");
    if (!box) return;
    var list = all.filter(function (x) {
      if (tagFilter !== "all" && tagOf(x) !== tagFilter) return false;
      if (filter !== "all" && x.species !== filter) return false;
      return true;
    });
    list = list.slice().sort(function (a, b) { return (b.date || "") < (a.date || "") ? -1 : 1; });

    if (!list.length) {
      box.innerHTML = '<div class="status">아직 기록이 없습니다.<br>오늘 잡은 것을 남겨 보세요 🐟</div>';
      return;
    }

    box.innerHTML = list.map(function (x) {
      var cond = x.cond;
      var condText = cond
        ? "🌊 " + fmt(cond.wave, 1) + "m · 💨 " + fmt(cond.wind, 1) + "m/s · 🌡 " + fmt(cond.sst, 1) + "°C"
        : "";
      return '<div class="catch-item" data-id="' + x.id + '">' +
        '<div class="catch-main">' +
          '<div class="catch-species">' + HJ.esc(x.species) +
            (x.size ? '<span class="tag" style="font-size:10px;padding:1px 6px;border-radius:5px;background:var(--surface-3);color:var(--text-2)">' + x.size + "cm</span>" : "") +
            '<span class="catch-tag catch-tag-' + tagOf(x) + '">' + tagLabel(tagOf(x)) + "</span>" +
          "</div>" +
          '<div class="catch-meta"><span>📅 ' + HJ.esc(x.date) + "</span><span>📍 " + HJ.esc(x.spot) + "</span>" +
            (x.tide ? "<span>🌊 " + HJ.esc(x.tide) + "</span>" : "") +
            (x.method ? "<span>🪱 " + HJ.esc(x.method) + "</span>" : "") + "</div>" +
          (condText ? '<div class="catch-cond">' + condText + "</div>" : "") +
          (x.note ? '<div class="catch-cond" style="font-family:var(--font)">' + HJ.esc(x.note) + "</div>" : "") +
        "</div>" +
        '<div class="catch-count">' + (x.count || 1) + "마리</div>" +
        '<div class="catch-acts">' +
          '<button type="button" data-edit="' + x.id + '">✎</button>' +
          '<button type="button" data-del="' + x.id + '">✕</button>' +
        "</div>" +
      "</div>";
    }).join("");

    $$("#catchList [data-edit]").forEach(function (b) {
      b.onclick = function () {
        var item = load().find(function (x) { return x.id === b.dataset.edit; });
        if (item) openSheet({ id: item.id });
      };
    });
    $$("#catchList [data-del]").forEach(function (b) {
      b.onclick = function () {
        if (!confirm("이 기록을 삭제할까요?")) return;
        saveAll(load().filter(function (x) { return x.id !== b.dataset.del; }));
        render();
        HJ.toast("삭제했습니다.");
      };
    });
  }

  function renderTop(all) {
    var box = $("#catchTop");
    if (!box) return;
    if (!all.length) { box.innerHTML = '<div class="status">기록이 쌓이면 포인트별 성적이 나옵니다.</div>'; return; }
    var bySpot = {};
    all.forEach(function (x) {
      var k = x.spot || "-";
      if (!bySpot[k]) bySpot[k] = { count: 0, trips: 0, species: {} };
      bySpot[k].count += x.count || 0;
      bySpot[k].trips += 1;
      bySpot[k].species[x.species] = (bySpot[k].species[x.species] || 0) + (x.count || 0);
    });
    var rows = Object.keys(bySpot).map(function (k) {
      var v = bySpot[k];
      var top = Object.keys(v.species).sort(function (a, b) { return v.species[b] - v.species[a]; })[0];
      return { spot: k, count: v.count, trips: v.trips, top: top };
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, 6);

    box.innerHTML = rows.map(function (r) {
      return '<div class="catch-item" style="grid-template-columns:1fr auto">' +
        '<div class="catch-main"><div class="catch-species" style="font-size:13.5px">📍 ' + HJ.esc(r.spot) + "</div>" +
        '<div class="catch-meta"><span>' + r.trips + "회 출조</span><span>주력 " + HJ.esc(r.top) + "</span></div></div>" +
        '<div class="catch-count">' + r.count + "마리</div></div>";
    }).join("");
  }

  /* ---------------- export ---------------- */
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }

  function exportCSV() {
    var all = load();
    if (!all.length) { HJ.toast("내보낼 기록이 없습니다.", true); return; }
    var head = ["date", "tag", "spot", "species", "count", "size_cm", "tide", "method", "wave_m", "wind_ms", "sst_c", "note"];
    var rows = [head.join(",")];
    all.forEach(function (x) {
      var c = x.cond || {};
      rows.push([x.date, tagOf(x), x.spot, x.species, x.count, x.size || "", x.tide || "", x.method || "",
        c.wave !== undefined ? c.wave : "", c.wind !== undefined ? c.wind : "", c.sst !== undefined ? c.sst : "",
        (x.note || "").replace(/"/g, '""')].map(function (v) {
        var s = v === null || v === undefined ? "" : String(v);
        return /[",\n]/.test(s) ? '"' + s + '"' : s;
      }).join(","));
    });
    download("haerujil-catch-" + todayISO().replace(/-/g, "") + ".csv", "\uFEFF" + rows.join("\r\n"), "text/csv;charset=utf-8");
    HJ.toast("CSV로 내보냈습니다.");
  }

  function backupJSON() {
    var payload = { app: "해루질 올인원", kind: "catch-log", exportedAt: new Date().toISOString(), items: load() };
    download("haerujil-backup-" + todayISO().replace(/-/g, "") + ".json", JSON.stringify(payload, null, 2), "application/json");
    HJ.toast("JSON 백업을 저장했습니다.");
  }

  /* ---------------- init ---------------- */
  function init() {
    var add = $("#catchAddBtn");
    if (add) add.onclick = function () { openSheet(); };

    $$("[data-close]").forEach(function (b) {
      if (b.dataset.close === "catchSheet") b.onclick = function () { closeSheet(); };
    });
    var sheet = $("#catchSheet");
    if (sheet) sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });

    var form = $("#catchForm");
    if (form) form.addEventListener("submit", submit);

    var ex = $("#catchExport");
    if (ex) ex.onclick = exportCSV;
    var bk = $("#catchBackup");
    if (bk) bk.onclick = backupJSON;

    render();
  }

  window.HJ_CATCH = { openSheet: openSheet, render: render, load: load };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
