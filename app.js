(function () {
  "use strict";

  const JENIS_LABEL = {
    umum: "Umum",
    cum_laude: "Cum Laude",
    disabilitas: "Disabilitas",
    putra_putri_papua: "Putra/Putri Papua",
  };

  const JENIS_ORDER = ["umum", "cum_laude", "disabilitas", "putra_putri_papua"];

  const state = {
    raw: null,
    items: [],
    filtered: [],
    page: 1,
    pageSize: 25,
    sort: "kuota-desc",
    filters: {
      search: "",
      instansi: "",
      strata: "",
      jurusan: "",
      jenis: "",
      lokasi: "",
      minKuota: 0,
      minGaji: 0,
      hasGaji: false,
      hasDesc: false,
      hasQual: false,
    },
  };

  const el = {
    header: document.getElementById("site-header"),
    kpiEntri: document.getElementById("kpi-entri"),
    kpiEntriSub: document.getElementById("kpi-entri-sub"),
    kpiKuota: document.getElementById("kpi-kuota"),
    kpiKuotaSub: document.getElementById("kpi-kuota-sub"),
    kpiInstansi: document.getElementById("kpi-instansi"),
    kpiInstansiSub: document.getElementById("kpi-instansi-sub"),
    kpiJenisSummary: document.getElementById("kpi-jenis-summary"),
    instansiRail: document.getElementById("instansi-rail"),
    instansiActiveHint: document.getElementById("instansi-active-hint"),
    filterSearch: document.getElementById("filter-search"),
    clearSearch: document.getElementById("clear-search"),
    filterInstansi: document.getElementById("filter-instansi"),
    filterStrata: document.getElementById("filter-strata"),
    filterJurusan: document.getElementById("filter-jurusan"),
    jurusanDatalist: document.getElementById("jurusan-datalist"),
    filterJenis: document.getElementById("filter-jenis"),
    filterLokasi: document.getElementById("filter-lokasi"),
    lokasiDatalist: document.getElementById("lokasi-datalist"),
    filterMinKuota: document.getElementById("filter-min-kuota"),
    filterMinGaji: document.getElementById("filter-min-gaji"),
    filterHasGaji: document.getElementById("filter-has-gaji"),
    filterHasDesc: document.getElementById("filter-has-desc"),
    filterHasQual: document.getElementById("filter-has-qual"),
    btnResetFilters: document.getElementById("btn-reset-filters"),
    btnEmptyReset: document.getElementById("btn-empty-reset"),
    activeFilterCount: document.getElementById("active-filter-count"),
    activeFilterPills: document.getElementById("active-filter-pills"),
    pageSize: document.getElementById("page-size"),
    sortSelect: document.getElementById("sort-select"),
    tableStatus: document.getElementById("table-status"),
    tableBody: document.getElementById("table-body"),
    emptyState: document.getElementById("empty-state"),
    paginationInfo: document.getElementById("pagination-info"),
    paginationControls: document.getElementById("pagination-controls"),
    btnExportCsv: document.getElementById("btn-export-csv"),
    btnExportJson: document.getElementById("btn-export-json"),
    modal: document.getElementById("detail-modal"),
    modalInstansiLine: document.getElementById("modal-instansi-line"),
    modalTitle: document.getElementById("modal-title"),
    modalBody: document.getElementById("modal-body"),
    modalFooter: document.getElementById("modal-footer"),
    modalClose: document.getElementById("modal-close"),
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString("id-ID");
  }

  function formatRupiah(val) {
    if (val === null || val === undefined || val === "") return null;
    const num = Number(val);
    if (!Number.isFinite(num)) return null;
    return "Rp " + Math.round(num).toLocaleString("id-ID");
  }

  function formatGajiRange(gaji) {
    if (!gaji) return null;
    const minStr = formatRupiah(gaji.min);
    const maxStr = formatRupiah(gaji.max);
    if (minStr && maxStr) return `${minStr} s.d. ${maxStr}`;
    return minStr || maxStr || null;
  }

  function parseGajiNum(val) {
    if (val === null || val === undefined || val === "") return 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  function getJenisMap(item) {
    const map = {};
    const locs = item.lokasi || [];
    if (locs.length > 0) {
      for (const loc of locs) {
        const j = loc.jenis || "umum";
        map[j] = (map[j] || 0) + Number(loc.jumlah_kuota || 0);
      }
    } else {
      const j = item.jenis_formasi || "umum";
      map[j] = Number(item.jumlah_formasi || 0);
    }
    return map;
  }

  function getEffectiveKuota(item) {
    const jenis = state.filters.jenis;
    if (!jenis) return Number(item.jumlah_formasi || 0);
    const map = getJenisMap(item);
    return map[jenis] || 0;
  }

  function getPrimaryLocationText(item) {
    const unit = (item.unit_kerja && item.unit_kerja.nama) || "";
    if (unit) return unit;
    const names = [...new Set((item.lokasi || []).map((l) => (l.nama_lokasi || "").trim()).filter(Boolean))];
    return names.join(", ");
  }

  function getReferenceInfo(item) {
    const raw = (item.sumber_url || "").trim();
    if (!raw) return null;
    const isPdf = raw.toLowerCase().endsWith(".pdf");
    const href = /^https?:\/\//i.test(raw) ? raw : encodeURI(raw);
    return {
      isPdf,
      href,
      raw,
      shortLabel: isPdf ? "PDF" : "Web",
      fullLabel: isPdf ? "Buka PDF referensi" : "Buka portal sumber",
    };
  }

  function prepareItems(data) {
    return (data.formasi || []).map((item) => {
      const quals = Array.isArray(item.kualifikasi_pendidikan_list) ? item.kualifikasi_pendidikan_list : [];
      const lokasiNames = (item.lokasi || []).map((l) => (l.nama_lokasi || "").trim()).filter(Boolean);
      const unitNama = (item.unit_kerja && item.unit_kerja.nama) || "";
      const jenisMap = getJenisMap(item);
      const gajiMinNum = parseGajiNum(item.gaji && item.gaji.min);
      const gajiMaxNum = parseGajiNum(item.gaji && item.gaji.max);

      const searchBlob = [
        item.nama_formasi,
        item.kode_formasi,
        item.kategori_jabatan,
        item.instansi,
        item.instansi_singkat,
        item.strata_pendidikan,
        item.kualifikasi_pendidikan,
        quals.join(" "),
        unitNama,
        lokasiNames.join(" "),
        item.deskripsi_singkat,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const qualBlob = (quals.length ? quals.join(" | ") : item.kualifikasi_pendidikan || "").toLowerCase();
      const lokBlob = [unitNama, ...lokasiNames].filter(Boolean).join(" | ").toLowerCase();

      return {
        ...item,
        _quals: quals,
        _jenisMap: jenisMap,
        _gajiMinNum: gajiMinNum,
        _gajiMaxNum: gajiMaxNum,
        _lokasiText: getPrimaryLocationText(item),
        _ref: getReferenceInfo(item),
        _searchBlob: searchBlob,
        _qualBlob: qualBlob,
        _lokBlob: lokBlob,
      };
    });
  }

  function populateFilterOptions() {
    const instList = state.raw.ringkasan_instansi || [];
    el.filterInstansi.innerHTML = `<option value="">Semua instansi (${instList.length})</option>`;
    for (const inst of instList) {
      const opt = document.createElement("option");
      opt.value = inst.instansi_singkat;
      opt.textContent = `${inst.instansi_singkat} (${formatNumber(inst.total_kuota)} kuota)`;
      el.filterInstansi.appendChild(opt);
    }
    renderInstansiRail();

    const strataCounts = new Map();
    for (const item of state.items) {
      const key = item.strata_pendidikan || "__NULL__";
      strataCounts.set(key, (strataCounts.get(key) || 0) + 1);
    }
    const preferredOrder = ["SLTA", "D3", "D4/S1", "S2", "Profesi", "S2/Profesi", "__NULL__"];
    const sortedStrata = [...strataCounts.keys()].sort((a, b) => {
      const ia = preferredOrder.indexOf(a);
      const ib = preferredOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, "id");
    });
    el.filterStrata.innerHTML = '<option value="">Semua jenjang</option>';
    for (const key of sortedStrata) {
      const opt = document.createElement("option");
      opt.value = key;
      const label = key === "__NULL__" ? "Belum dirinci" : key;
      opt.textContent = `${label} (${strataCounts.get(key)} entri)`;
      el.filterStrata.appendChild(opt);
    }

    const qualSet = new Set();
    for (const item of state.items) {
      for (const q of item._quals) {
        if (q) qualSet.add(q);
      }
    }
    const sortedQuals = [...qualSet].sort((a, b) => a.localeCompare(b, "id"));
    el.jurusanDatalist.innerHTML = sortedQuals
      .map((q) => `<option value="${escapeHtml(q)}"></option>`)
      .join("");

    const lokSet = new Set();
    for (const item of state.items) {
      if (item.unit_kerja && item.unit_kerja.nama) lokSet.add(item.unit_kerja.nama.trim());
      for (const loc of item.lokasi || []) {
        if (loc.nama_lokasi && loc.nama_lokasi.trim()) lokSet.add(loc.nama_lokasi.trim());
      }
    }
    const sortedLoks = [...lokSet].sort((a, b) => a.localeCompare(b, "id"));
    el.lokasiDatalist.innerHTML = sortedLoks
      .map((l) => `<option value="${escapeHtml(l)}"></option>`)
      .join("");
  }

  function renderInstansiRail() {
    const instList = [...(state.raw.ringkasan_instansi || [])].sort((a, b) => b.total_kuota - a.total_kuota);
    const activeInst = state.filters.instansi;

    el.instansiActiveHint.textContent = activeInst
      ? `Terpilih: ${activeInst}`
      : `Semua ${instList.length} instansi`;

    const allSegment = `
      <label class="inst-segment inst-segment-all ${activeInst === "" ? "is-active" : ""}">
        <input type="radio" name="instansi-rail-opt" value="" ${activeInst === "" ? "checked" : ""} />
        <span class="inst-seg-name">Semua instansi</span>
        <span class="inst-seg-count">${formatNumber(state.raw.total_kuota_formasi)}</span>
      </label>
    `;

    const itemSegments = instList
      .map((inst) => {
        const isActive = activeInst === inst.instansi_singkat;
        return `
          <label class="inst-segment ${isActive ? "is-active" : ""}" title="${escapeHtml(inst.instansi)}: ${formatNumber(inst.total_entri)} entri, ${formatNumber(inst.total_kuota)} kuota">
            <input type="radio" name="instansi-rail-opt" value="${escapeHtml(inst.instansi_singkat)}" ${isActive ? "checked" : ""} />
            <span class="inst-seg-name">${escapeHtml(inst.instansi_singkat)}</span>
            <span class="inst-seg-count">${formatNumber(inst.total_kuota)}</span>
          </label>
        `;
      })
      .join("");

    el.instansiRail.innerHTML = allSegment + itemSegments;
  }

  function matchesTokens(blob, query) {
    const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    return tokens.every((tok) => blob.includes(tok));
  }

  function applyFiltersAndSort() {
    const f = state.filters;

    const result = state.items.filter((item) => {
      if (f.instansi && item.instansi_singkat !== f.instansi) return false;
      if (f.strata) {
        const s = item.strata_pendidikan || "__NULL__";
        if (s !== f.strata) return false;
      }
      if (f.jenis && !(item._jenisMap[f.jenis] > 0)) return false;
      if (f.search && !matchesTokens(item._searchBlob, f.search)) return false;
      if (f.jurusan && !matchesTokens(item._qualBlob, f.jurusan)) return false;
      if (f.lokasi && !matchesTokens(item._lokBlob, f.lokasi)) return false;

      const kuota = getEffectiveKuota(item);
      if (f.minKuota > 0 && kuota < f.minKuota) return false;

      const gajiTop = item._gajiMaxNum || item._gajiMinNum;
      if (f.hasGaji && gajiTop <= 0) return false;
      if (f.minGaji > 0 && gajiTop < f.minGaji) return false;
      if (f.hasDesc && !(item.deskripsi_singkat || "").trim()) return false;
      if (f.hasQual && item._quals.length === 0) return false;

      return true;
    });

    const [sortField, sortDir] = state.sort.split("-");
    const mul = sortDir === "asc" ? 1 : -1;

    result.sort((a, b) => {
      switch (sortField) {
        case "no":
          return (a.id - b.id) * mul;
        case "instansi":
          return a.instansi_singkat.localeCompare(b.instansi_singkat, "id") * mul || (a.id - b.id);
        case "nama":
          return a.nama_formasi.localeCompare(b.nama_formasi, "id") * mul || (a.id - b.id);
        case "strata":
          return (a.strata_pendidikan || "").localeCompare(b.strata_pendidikan || "", "id") * mul || (a.id - b.id);
        case "lokasi":
          return a._lokasiText.localeCompare(b._lokasiText, "id") * mul || (a.id - b.id);
        case "gaji": {
          const ga = a._gajiMaxNum || a._gajiMinNum;
          const gb = b._gajiMaxNum || b._gajiMinNum;
          return (ga - gb) * mul || (getEffectiveKuota(b) - getEffectiveKuota(a));
        }
        case "kuota":
        default:
          return (getEffectiveKuota(a) - getEffectiveKuota(b)) * mul || (a.id - b.id);
      }
    });

    state.filtered = result;
    const totalPages = getTotalPages();
    if (state.page > totalPages) state.page = Math.max(1, totalPages);

    renderAll();
  }

  function getTotalPages() {
    if (state.pageSize === "all") return 1;
    return Math.max(1, Math.ceil(state.filtered.length / Number(state.pageSize)));
  }

  function renderAll() {
    renderKPIs();
    renderInstansiRail();
    renderActiveFilterPills();
    renderTableHeaders();
    renderTable();
    renderPagination();
  }

  function renderKPIs() {
    const totalAllEntri = state.items.length;
    const totalAllKuota = state.raw.total_kuota_formasi || 0;

    let kuotaFiltered = 0;
    const instSet = new Set();
    const jenisTotals = { umum: 0, cum_laude: 0, disabilitas: 0, putra_putri_papua: 0 };

    for (const item of state.filtered) {
      kuotaFiltered += getEffectiveKuota(item);
      instSet.add(item.instansi_singkat);
      for (const j of JENIS_ORDER) {
        if (!state.filters.jenis || state.filters.jenis === j) {
          jenisTotals[j] += item._jenisMap[j] || 0;
        }
      }
    }

    el.kpiEntri.textContent = formatNumber(state.filtered.length);
    el.kpiEntriSub.textContent = `dari ${formatNumber(totalAllEntri)} total entri`;

    el.kpiKuota.textContent = formatNumber(kuotaFiltered);
    el.kpiKuotaSub.textContent = state.filters.jenis
      ? `alokasi ${JENIS_LABEL[state.filters.jenis]}`
      : `dari ${formatNumber(totalAllKuota)} total kuota`;

    el.kpiInstansi.textContent = formatNumber(instSet.size);
    el.kpiInstansiSub.textContent = `dari ${state.raw.total_instansi} instansi`;

    el.kpiJenisSummary.innerHTML = JENIS_ORDER.map((j) => {
      if (state.filters.jenis && state.filters.jenis !== j) return "";
      return `
        <div class="ledger-break-item">
          <span>${escapeHtml(JENIS_LABEL[j])}</span>
          <strong>${formatNumber(jenisTotals[j] || 0)}</strong>
        </div>
      `;
    }).join("");
  }

  function renderActiveFilterPills() {
    const f = state.filters;
    const pills = [];

    if (f.search) pills.push({ key: "search", label: `Kata kunci: "${f.search}"` });
    if (f.instansi) pills.push({ key: "instansi", label: `Instansi: ${f.instansi}` });
    if (f.strata) pills.push({ key: "strata", label: `Jenjang: ${f.strata === "__NULL__" ? "Belum dirinci" : f.strata}` });
    if (f.jurusan) pills.push({ key: "jurusan", label: `Prodi: "${f.jurusan}"` });
    if (f.jenis) pills.push({ key: "jenis", label: `Alokasi: ${JENIS_LABEL[f.jenis]}` });
    if (f.lokasi) pills.push({ key: "lokasi", label: `Penempatan: "${f.lokasi}"` });
    if (f.minKuota > 0) pills.push({ key: "minKuota", label: `Kuota minimal ${formatNumber(f.minKuota)}` });
    if (f.minGaji > 0) pills.push({ key: "minGaji", label: `Gaji minimal ${formatRupiah(f.minGaji)}` });
    if (f.hasGaji) pills.push({ key: "hasGaji", label: "Mencantumkan gaji" });
    if (f.hasDesc) pills.push({ key: "hasDesc", label: "Memiliki deskripsi" });
    if (f.hasQual) pills.push({ key: "hasQual", label: "Mencantumkan prodi" });

    el.clearSearch.classList.toggle("is-hidden", !f.search);

    if (pills.length === 0) {
      el.activeFilterCount.classList.add("is-hidden");
      el.activeFilterPills.classList.add("is-hidden");
      el.activeFilterPills.innerHTML = "";
      return;
    }

    el.activeFilterCount.textContent = `${pills.length} filter aktif`;
    el.activeFilterCount.classList.remove("is-hidden");
    el.activeFilterPills.classList.remove("is-hidden");
    el.activeFilterPills.innerHTML = pills
      .map(
        (p) => `
        <span class="filter-pill">
          <span>${escapeHtml(p.label)}</span>
          <button type="button" data-clear-filter="${escapeHtml(p.key)}" aria-label="Hapus filter ${escapeHtml(p.label)}">&times;</button>
        </span>
      `
      )
      .join("");
  }

  function renderTableHeaders() {
    const [sortField, sortDir] = state.sort.split("-");
    document.querySelectorAll("#formasi-table thead th.sortable").forEach((th) => {
      const col = th.getAttribute("data-sort");
      const ind = th.querySelector(".sort-ind");
      if (col === sortField) {
        th.classList.add("sorted");
        if (ind) ind.textContent = sortDir === "asc" ? "▲" : "▼";
      } else {
        th.classList.remove("sorted");
        if (ind) ind.textContent = "⇅";
      }
    });
  }

  function renderTable() {
    const total = state.filtered.length;
    if (total === 0) {
      el.tableBody.innerHTML = "";
      el.emptyState.classList.remove("is-hidden");
      el.tableStatus.textContent = "0 lowongan ditemukan";
      return;
    }

    el.emptyState.classList.add("is-hidden");
    const size = state.pageSize === "all" ? total : Number(state.pageSize);
    const startIdx = (state.page - 1) * size;
    const endIdx = Math.min(total, startIdx + size);
    const pageItems = state.filtered.slice(startIdx, endIdx);

    el.tableStatus.textContent = `Menampilkan ${formatNumber(startIdx + 1)} s.d. ${formatNumber(endIdx)} dari ${formatNumber(total)} lowongan`;

    el.tableBody.innerHTML = pageItems
      .map((item, idx) => {
        const rowNo = startIdx + idx + 1;
        const kuota = getEffectiveKuota(item);
        const strataLabel = item.strata_pendidikan || "Belum dirinci";
        const lokasiText = item._lokasiText || "Tidak dirinci";
        const gajiText = formatGajiRange(item.gaji);
        const delayMs = Math.min(idx * 12, 160);

        const maxShown = 2;
        let qualHtml = '<span class="muted-na">Tidak dirinci di dokumen</span>';
        if (item._quals.length > 0) {
          const shownText = item._quals.slice(0, maxShown).map((q) => escapeHtml(q)).join(", ");
          const extraCount = item._quals.length - maxShown;
          const extraNote =
            extraCount > 0 ? ` <span class="qual-more-note">(+${extraCount} prodi lainnya)</span>` : "";
          qualHtml = `<div class="qual-summary">${shownText}${extraNote}</div>`;
        }

        const alokasiHtml = JENIS_ORDER.filter((j) => (item._jenisMap[j] || 0) > 0)
          .map((j) => `<span class="tag tag-${j}">${escapeHtml(JENIS_LABEL[j])}: ${formatNumber(item._jenisMap[j])}</span>`)
          .join("");

        const refBtnHtml = item._ref
          ? `<a class="btn-row ${item._ref.isPdf ? "btn-row-pdf" : ""}" href="${escapeHtml(item._ref.href)}" target="_blank" rel="noopener" data-stop-row title="${escapeHtml(item._ref.fullLabel)}: ${escapeHtml(item._ref.raw)}">${escapeHtml(item._ref.shortLabel)}</a>`
          : "";

        return `
          <tr data-item-id="${item.id}" style="animation-delay:${delayMs}ms">
            <td class="col-no">${rowNo}</td>
            <td class="col-instansi">
              <div class="inst-name-cell" title="${escapeHtml(item.instansi)}">${escapeHtml(item.instansi_singkat)}</div>
            </td>
            <td class="col-jabatan">
              <div class="jabatan-title">${escapeHtml(item.nama_formasi)}</div>
              ${item.kode_formasi || item.kategori_jabatan ? `<div class="jabatan-sub">${escapeHtml([item.kode_formasi, item.kategori_jabatan].filter(Boolean).join(" / "))}</div>` : ""}
            </td>
            <td class="col-strata">
              <span class="strata-text">${escapeHtml(strataLabel)}</span>
            </td>
            <td class="col-kual">${qualHtml}</td>
            <td class="col-lokasi">${escapeHtml(lokasiText)}</td>
            <td class="col-kuota">
              <div class="kuota-total">${formatNumber(kuota)} kursi</div>
              <div class="alokasi-tags">${alokasiHtml}</div>
            </td>
            <td class="col-gaji">
              ${gajiText ? `<span class="gaji-val">${escapeHtml(gajiText)}</span>` : '<span class="muted-na">Lihat SSCASN</span>'}
            </td>
            <td class="col-aksi">
              <div class="row-actions">
                ${refBtnHtml}
                <button class="btn-row" type="button" data-open-id="${item.id}">Detail</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderPagination() {
    const total = state.filtered.length;
    const totalPages = getTotalPages();
    if (total === 0 || state.pageSize === "all") {
      el.paginationInfo.textContent = total ? `Menampilkan seluruh ${formatNumber(total)} lowongan` : "";
      el.paginationControls.innerHTML = "";
      return;
    }

    const size = Number(state.pageSize);
    const startIdx = (state.page - 1) * size + 1;
    const endIdx = Math.min(total, state.page * size);
    el.paginationInfo.textContent = `Halaman ${state.page} dari ${totalPages} (${formatNumber(startIdx)} s.d. ${formatNumber(endIdx)} dari ${formatNumber(total)})`;

    const pages = [];
    const delta = 2;
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= state.page - delta && i <= state.page + delta)) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== "...") {
        pages.push("...");
      }
    }

    const buttons = [];
    buttons.push(`<button class="page-btn" type="button" data-page="${state.page - 1}" ${state.page <= 1 ? "disabled" : ""}>Sebelumnya</button>`);
    for (const p of pages) {
      if (p === "...") {
        buttons.push('<span class="page-ellipsis">&hellip;</span>');
      } else {
        buttons.push(`<button class="page-btn ${p === state.page ? "active" : ""}" type="button" data-page="${p}">${p}</button>`);
      }
    }
    buttons.push(`<button class="page-btn" type="button" data-page="${state.page + 1}" ${state.page >= totalPages ? "disabled" : ""}>Berikutnya</button>`);
    el.paginationControls.innerHTML = buttons.join("");
  }

  function openDetailModal(itemId) {
    const item = state.items.find((x) => x.id === itemId);
    if (!item) return;

    const metaBits = [
      item.instansi,
      item.kode_formasi ? `Kode ${item.kode_formasi}` : "",
      item.strata_pendidikan || "",
      item.kategori_jabatan || "",
    ].filter(Boolean);

    el.modalInstansiLine.textContent = metaBits.join(" / ");
    el.modalTitle.textContent = item.nama_formasi;

    const gajiText = formatGajiRange(item.gaji) || "Tidak dicantumkan di sumber (lihat SSCASN)";
    const unitText = item._lokasiText || "Tidak dirinci";

    const lokasiRows = (item.lokasi || []).length
      ? item.lokasi
          .map(
            (loc) => `
          <div class="modal-lokasi-row">
            <strong>${escapeHtml((loc.nama_lokasi || "").trim() || unitText)}</strong>
            <span class="tag tag-${escapeHtml(loc.jenis || "umum")}">
              ${escapeHtml(JENIS_LABEL[loc.jenis] || loc.jenis)}: ${formatNumber(loc.jumlah_kuota)}
            </span>
          </div>
        `
          )
          .join("")
      : `<div class="modal-lokasi-row"><strong>${escapeHtml(unitText)}</strong><span>${formatNumber(item.jumlah_formasi)}</span></div>`;

    const qualsHtml =
      item._quals.length > 0
        ? `
          <div class="modal-qual-tools">
            <input id="modal-qual-filter" class="modal-qual-search" type="search" placeholder="Cari di antara ${item._quals.length} program studi..." />
            <button id="modal-copy-quals" class="btn btn-outline" type="button">Salin prodi</button>
          </div>
          <ul id="modal-qual-list" class="modal-qual-list">
            ${item._quals.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}
          </ul>
        `
        : '<p class="muted-na">Kualifikasi pendidikan rinci tidak tercantum dalam dokumen sumber ini.</p>';

    el.modalBody.innerHTML = `
      <div class="modal-stats">
        <div class="modal-stat-cell">
          <span>Total kuota jabatan</span>
          <strong>${formatNumber(item.jumlah_formasi)} formasi</strong>
        </div>
        <div class="modal-stat-cell">
          <span>Rentang penghasilan</span>
          <strong>${escapeHtml(gajiText)}</strong>
        </div>
        <div class="modal-stat-cell">
          <span>Unit kerja / penempatan</span>
          <strong>${escapeHtml(unitText)}</strong>
        </div>
      </div>

      <div class="modal-section">
        <h3>Rincian alokasi dan lokasi</h3>
        <div class="modal-lokasi-list">${lokasiRows}</div>
      </div>

      <div class="modal-section">
        <h3>Deskripsi pekerjaan</h3>
        <p class="modal-prose">${
          item.deskripsi_singkat ? escapeHtml(item.deskripsi_singkat) : '<span class="muted-na">Deskripsi pekerjaan tidak dicantumkan dalam pengumuman ini.</span>'
        }</p>
      </div>

      <div class="modal-section">
        <h3>Kualifikasi pendidikan (${item._quals.length} program studi)</h3>
        ${qualsHtml}
      </div>
    `;

    const refActionHtml = item._ref
      ? `<a class="btn ${item._ref.isPdf ? "btn-pdf" : "btn-primary"}" href="${escapeHtml(item._ref.href)}" target="_blank" rel="noopener">${escapeHtml(item._ref.fullLabel)}</a>`
      : "";

    el.modalFooter.innerHTML = `
      <div class="modal-source-note"><strong>Sumber:</strong> ${escapeHtml(item.sumber_url || item.sumber_file || "-")}</div>
      <div>${refActionHtml}</div>
    `;

    el.modal.classList.add("is-open");
    el.modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    const qualFilterInput = document.getElementById("modal-qual-filter");
    const qualListEl = document.getElementById("modal-qual-list");
    const copyBtn = document.getElementById("modal-copy-quals");

    if (qualFilterInput && qualListEl) {
      qualFilterInput.addEventListener("input", () => {
        const q = qualFilterInput.value.toLowerCase().trim();
        const subset = q ? item._quals.filter((x) => x.toLowerCase().includes(q)) : item._quals;
        qualListEl.innerHTML = subset.length
          ? subset.map((s) => `<li>${escapeHtml(s)}</li>`).join("")
          : '<li class="muted-na">Tidak ada prodi yang cocok.</li>';
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(item._quals.join(", "));
          copyBtn.textContent = "Tersalin";
          setTimeout(() => {
            copyBtn.textContent = "Salin prodi";
          }, 1500);
        } catch (_) {
          copyBtn.textContent = "Gagal menyalin";
        }
      });
    }
  }

  function closeDetailModal() {
    el.modal.classList.remove("is-open");
    el.modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function resetAllFilters() {
    state.filters = {
      search: "",
      instansi: "",
      strata: "",
      jurusan: "",
      jenis: "",
      lokasi: "",
      minKuota: 0,
      minGaji: 0,
      hasGaji: false,
      hasDesc: false,
      hasQual: false,
    };
    state.page = 1;
    syncInputsFromState();
    applyFiltersAndSort();
  }

  function clearSingleFilter(key) {
    if (key in state.filters) {
      if (typeof state.filters[key] === "boolean") state.filters[key] = false;
      else if (typeof state.filters[key] === "number") state.filters[key] = 0;
      else state.filters[key] = "";
    }
    state.page = 1;
    syncInputsFromState();
    applyFiltersAndSort();
  }

  function syncInputsFromState() {
    const f = state.filters;
    el.filterSearch.value = f.search;
    el.filterInstansi.value = f.instansi;
    el.filterStrata.value = f.strata;
    el.filterJurusan.value = f.jurusan;
    el.filterJenis.value = f.jenis;
    el.filterLokasi.value = f.lokasi;
    el.filterMinKuota.value = String(f.minKuota);
    el.filterMinGaji.value = String(f.minGaji);
    el.filterHasGaji.checked = f.hasGaji;
    el.filterHasDesc.checked = f.hasDesc;
    el.filterHasQual.checked = f.hasQual;
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportFilteredCsv() {
    const headers = [
      "No",
      "Instansi",
      "Kode Formasi",
      "Nama Formasi",
      "Kategori",
      "Jenjang",
      "Kualifikasi Pendidikan",
      "Unit Kerja / Penempatan",
      "Kuota Total",
      "Umum",
      "Cum Laude",
      "Disabilitas",
      "Putra/Putri Papua",
      "Gaji Min",
      "Gaji Max",
      "Deskripsi",
      "Sumber",
    ];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = state.filtered.map((item, idx) =>
      [
        idx + 1,
        item.instansi_singkat,
        item.kode_formasi || "",
        item.nama_formasi,
        item.kategori_jabatan || "",
        item.strata_pendidikan || "",
        item._quals.join("; ") || item.kualifikasi_pendidikan || "",
        item._lokasiText,
        item.jumlah_formasi,
        item._jenisMap.umum || 0,
        item._jenisMap.cum_laude || 0,
        item._jenisMap.disabilitas || 0,
        item._jenisMap.putra_putri_papua || 0,
        item.gaji && item.gaji.min ? item.gaji.min : "",
        item.gaji && item.gaji.max ? item.gaji.max : "",
        item.deskripsi_singkat || "",
        item.sumber_url || item.sumber_file || "",
      ]
        .map(esc)
        .join(",")
    );
    const csv = "\uFEFF" + [headers.map(esc).join(","), ...rows].join("\n");
    downloadBlob(csv, "formasi_cpns_2026_filtered.csv", "text/csv;charset=utf-8;");
  }

  function exportFilteredJson() {
    const cleanItems = state.filtered.map((item) => {
      const copy = {};
      for (const [k, v] of Object.entries(item)) {
        if (!k.startsWith("_")) copy[k] = v;
      }
      return copy;
    });
    const payload = {
      exported_at: new Date().toISOString(),
      total_entri: cleanItems.length,
      total_kuota: cleanItems.reduce((acc, x) => acc + Number(x.jumlah_formasi || 0), 0),
      filters: state.filters,
      formasi: cleanItems,
    };
    downloadBlob(JSON.stringify(payload, null, 2) + "\n", "formasi_cpns_2026_filtered.json", "application/json;charset=utf-8;");
  }

  function bindEvents() {
    window.addEventListener(
      "scroll",
      () => {
        el.header.classList.toggle("is-scrolled", window.scrollY > 8);
      },
      { passive: true }
    );

    let searchTimer = null;
    const onTextFilter = (inputEl, key) => {
      inputEl.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          state.filters[key] = inputEl.value.trim();
          state.page = 1;
          applyFiltersAndSort();
        }, 120);
      });
    };

    onTextFilter(el.filterSearch, "search");
    onTextFilter(el.filterJurusan, "jurusan");
    onTextFilter(el.filterLokasi, "lokasi");

    el.clearSearch.addEventListener("click", () => clearSingleFilter("search"));

    el.filterInstansi.addEventListener("change", () => {
      state.filters.instansi = el.filterInstansi.value;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterStrata.addEventListener("change", () => {
      state.filters.strata = el.filterStrata.value;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterJenis.addEventListener("change", () => {
      state.filters.jenis = el.filterJenis.value;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterMinKuota.addEventListener("change", () => {
      state.filters.minKuota = Number(el.filterMinKuota.value || 0);
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterMinGaji.addEventListener("change", () => {
      state.filters.minGaji = Number(el.filterMinGaji.value || 0);
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterHasGaji.addEventListener("change", () => {
      state.filters.hasGaji = el.filterHasGaji.checked;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterHasDesc.addEventListener("change", () => {
      state.filters.hasDesc = el.filterHasDesc.checked;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.filterHasQual.addEventListener("change", () => {
      state.filters.hasQual = el.filterHasQual.checked;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.instansiRail.addEventListener("change", (e) => {
      const radio = e.target.closest('input[name="instansi-rail-opt"]');
      if (!radio) return;
      state.filters.instansi = radio.value;
      el.filterInstansi.value = state.filters.instansi;
      state.page = 1;
      applyFiltersAndSort();
    });

    el.btnResetFilters.addEventListener("click", resetAllFilters);
    el.btnEmptyReset.addEventListener("click", resetAllFilters);

    el.activeFilterPills.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-clear-filter]");
      if (!btn) return;
      clearSingleFilter(btn.getAttribute("data-clear-filter"));
    });

    el.pageSize.addEventListener("change", () => {
      state.pageSize = el.pageSize.value;
      state.page = 1;
      renderAll();
    });

    el.sortSelect.addEventListener("change", () => {
      state.sort = el.sortSelect.value;
      state.page = 1;
      applyFiltersAndSort();
    });

    document.querySelectorAll("#formasi-table thead th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.getAttribute("data-sort");
        const [curCol, curDir] = state.sort.split("-");
        const nextDir = curCol === col && curDir === "desc" ? "asc" : "desc";
        state.sort = `${col}-${nextDir}`;
        if ([...el.sortSelect.options].some((o) => o.value === state.sort)) {
          el.sortSelect.value = state.sort;
        }
        state.page = 1;
        applyFiltersAndSort();
      });
    });

    el.paginationControls.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-page]");
      if (!btn || btn.disabled) return;
      state.page = Number(btn.getAttribute("data-page"));
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    el.tableBody.addEventListener("click", (e) => {
      if (e.target.closest("[data-stop-row]")) return;
      const btn = e.target.closest("[data-open-id]");
      if (btn) {
        openDetailModal(Number(btn.getAttribute("data-open-id")));
        return;
      }
      const row = e.target.closest("tr[data-item-id]");
      if (row) {
        openDetailModal(Number(row.getAttribute("data-item-id")));
      }
    });

    el.modalClose.addEventListener("click", closeDetailModal);
    el.modal.addEventListener("click", (e) => {
      if (e.target === el.modal) closeDetailModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && el.modal.classList.contains("is-open")) {
        closeDetailModal();
      }
    });

    el.btnExportCsv.addEventListener("click", exportFilteredCsv);
    el.btnExportJson.addEventListener("click", exportFilteredJson);
  }

  async function loadDataset() {
    if (window.location.protocol !== "file:") {
      try {
        const res = await fetch("all_formasi_cpns_2026.json", { cache: "no-store" });
        if (res.ok) return await res.json();
      } catch (_) {
        // Fallback ke window.FORMASI_DATA dari data.js
      }
    }
    if (window.FORMASI_DATA) return window.FORMASI_DATA;
    throw new Error("Data all_formasi_cpns_2026.json dan data.js gagal dimuat.");
  }

  async function init() {
    try {
      const data = await loadDataset();
      state.raw = data;
      state.items = prepareItems(data);
      populateFilterOptions();
      bindEvents();
      applyFiltersAndSort();
    } catch (err) {
      el.tableStatus.textContent = err.message;
    }
  }

  init();
})();
