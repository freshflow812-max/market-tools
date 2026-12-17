(() => {
  "use strict";

  const state = {
    data: null,
    selection: null,
    weights: {},
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const byId = (items, id) => items.find((item) => item.id === id);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[char]);
  const direction = (score) => score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
  const sign = (value) => (value > 0 ? `+${value}` : String(value)).replace("-", "−").replace(".", ",");
  const arrow = (value) => value > 0 ? "↗" : value < 0 ? "↘" : "→";
  const factorKind = (factor) => factor.kind === "threshold" ? "ПЕРЕХОД ПОРОГА" : factor.kind === "expectation" ? "ОЖИДАНИЕ" : "СОБЫТИЕ";
  const storageKey = "pulse-macro-map-decision-v1";

  function readDecision() {
    try {
      const decision = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (!decision || typeof decision.weights !== "object") return null;
      if (!state.data.assets.every((asset) => Number.isInteger(decision.weights[asset.id]))) return null;
      if (Object.values(decision.weights).reduce((sum, value) => sum + value, 0) !== 100) return null;
      return decision;
    } catch (_) {
      return null;
    }
  }

  function modelWeights() {
    return Object.fromEntries(state.data.assets.map((asset) => [asset.id, asset.modelWeight]));
  }

  function cardAttributes(type, id) {
    return `type="button" class="map-card ${type}-card" data-type="${type}" data-id="${id}" id="card-${type}-${id}"`;
  }

  function weatherIcon(tone) {
    const rain = tone === "negative" ? '<path d="M29 57l-4 9M49 57l-4 9M69 57l-4 9" class="weather-rain"/>' : "";
    const sun = tone === "positive" ? '<circle cx="72" cy="16" r="9" class="weather-sun"/><path d="M72 0v4M72 28v4M56 16h-4M92 16h-4M61 5l-3-3M83 27l3 3M61 27l-3 3M83 5l3-3" class="weather-sun-rays"/>' : "";
    return `<svg class="weather-icon ${tone}" viewBox="0 0 96 72" aria-hidden="true">
      ${sun}<path class="weather-cloud" d="M22 54h49c13 0 21-7 21-16s-8-16-18-16C70 11 62 4 51 4 37 4 28 14 26 27 13 27 5 33 5 42c0 8 7 12 17 12z"/>${rain}
    </svg>`;
  }

  function assetWeather(tone) {
    return `<span class="asset-weather ${tone}" aria-hidden="true"><svg class="asset-contours" viewBox="0 0 220 100" preserveAspectRatio="xMaxYMid slice">
      <path d="M-20 83C25 31 66 112 124 63s97-23 128-50"/>
      <path d="M-20 95C25 43 66 124 124 75s97-23 128-50"/>
      <path d="M-20 69C25 17 66 98 124 49s97-23 128-50"/>
      <path d="M-20 57C25 5 66 86 124 37s97-23 128-50"/>
    </svg>${weatherIcon(tone)}</span>`;
  }

  function renderMeta() {
    const [year, month, day] = state.data.meta.date.split("-").map(Number);
    const months = ("января февраля марта апреля мая июня июля августа сентября октября ноября декабря").split(" ");
    const issueDate = $("#issue-date");
    issueDate.dateTime = state.data.meta.date;
    issueDate.textContent = `${day} ${months[month - 1]} ${year}`;
    const prefix = state.data.meta.mode === "generated_review" ? "Автоматический черновик" : "Демонстрационный снимок";
    $("#footer-note").textContent = `${prefix} на ${state.data.meta.date.split("-").reverse().join(".")}. Не является инвестиционной рекомендацией.`;
  }

  function renderDrivers() {
    $("#factors").innerHTML = state.data.factors.length ? state.data.factors.map((factor) => `
      <button ${cardAttributes("factor", factor.id)} data-variable-id="${factor.variableId}" data-direction="${factor.direction}">
        <span class="factor-weather">${weatherIcon(factor.direction)}</span>
        <span class="card-topline">
          <span class="card-label">${factorKind(factor)}${factor.status ? ` · ${escapeHtml(factor.status)}` : ""}</span>
          <span class="card-date">${escapeHtml(factor.date)}</span>
        </span>
        <span class="card-title">${escapeHtml(factor.title)}</span>
        <span class="card-description">${escapeHtml(factor.description)}</span>
        <span class="card-footer">
          <span class="source-tag">${escapeHtml(factor.source)}</span>
          <span class="direction-icon ${factor.direction}">${arrow(factor.direction === "negative" ? -1 : factor.direction === "positive" ? 1 : 0)}</span>
        </span>
      </button>
    `).join("") : `<div class="empty-state">На этой неделе основных факторов нет. Переменные продолжают работать самостоятельно.</div>`;
  }

  function renderVariables() {
    const observationsFor = (id) => state.data.variables.filter((item) => item.subVariableOf === id);
    $("#variables").innerHTML = state.data.variables.filter((item) => !item.subVariableOf).map((variable) => `
      <button ${cardAttributes("variable", variable.id)} data-direction="${variable.direction}">
        <span class="card-topline">
          <span class="card-label">${escapeHtml(variable.label)}</span>
          <span class="change-pill ${variable.direction}">${escapeHtml(variable.change)}</span>
        </span>
        <span class="card-title">${escapeHtml(variable.name)}</span>
        <span class="variable-value"><strong>${escapeHtml(variable.displayValue)}</strong><span>пред. ${escapeHtml(variable.displayPrevious)}</span></span>
        <span class="threshold">
          <span>Порог ${escapeHtml(variable.threshold)}</span>
          <span class="threshold-track"><i class="${variable.direction}" style="width:${Math.min(variable.strength, 100)}%"></i></span>
        </span>
        <span class="effect-line">${escapeHtml(variable.effect)}</span>
        ${observationsFor(variable.id).map((observation) => `<span class="variable-observation">
          <span class="observation-label">Индикатор изменения ожидания</span>
          <span class="observation-value">${escapeHtml(observation.name)}: <strong>${escapeHtml(observation.displayValue)}</strong></span>
          <span class="observation-period">${escapeHtml(observation.displayPrevious)}</span>
        </span>`).join("")}
      </button>
    `).join("");
  }

  function renderRateOutlook() {
    const model = state.svet;
    if (!model) return;
    const mainProbability = Math.round((model.market.probs[model.market.main] || 0) * 100);
    const meeting = model.meeting.split("-").reverse().join(".");
    $("#rate-source").href = model.sourceRun;
    $("#rate-source").innerHTML = `Расчёт ${model.date.split("-").reverse().join(".")} <span>↗</span>`;
    $("#rate-summary").innerHTML = `
      <div><span>Фундаментал</span><strong class="negative">${escapeHtml(model.zoneText)} · ${sign(model.score)}</strong></div>
      <div><span>Рынок свопов</span><strong>${escapeHtml(model.market.mainText)} · ${mainProbability}%</strong></div>
      <div><span>Заседание ${meeting}</span><strong>текущая ставка ${String(model.keyRate).replace(".", ",")}%</strong></div>
    `;
    const trend = { up: "↑", down: "↓", flat: "→" };
    $("#rate-indicators").innerHTML = model.rows.map((row) => {
      const tone = direction(row.score);
      return `<article class="rate-card" data-direction="${tone}">
        <div class="rate-card-top"><span>${escapeHtml(row.block)}</span><span class="rate-score ${tone}">${sign(row.score)}</span></div>
        <h3>${escapeHtml(row.name)}</h3>
        <div class="rate-value"><strong>${escapeHtml(row.now)}</strong><span>${trend[row.trend] || "→"}</span></div>
        <p>${escapeHtml(row.prev)}</p>
        <div class="rate-card-footer"><span>${escapeHtml(row.src)}</span><span>${escapeHtml(row.mapChannel)}</span></div>
      </article>`;
    }).join("");
  }

  function assetImpact(assetId) {
    const score = state.data.edges
      .filter((edge) => edge.assetId === assetId && byId(state.data.variables, edge.variableId).status === "active")
      .reduce((sum, edge) => sum + edge.score, 0);
    if (score > 0) return { score, text: `Поддержка +${score}` };
    if (score < 0) return { score, text: `Давление ${sign(score)}` };
    return { score, text: "Нейтральный фон" };
  }

  function renderAssets() {
    $("#assets").innerHTML = state.data.assets.map((asset) => {
      const weight = state.weights[asset.id];
      const delta = weight - asset.baseWeight;
      const impact = assetImpact(asset.id);
      return `
        <button ${cardAttributes("asset", asset.id)} style="--asset-color:${asset.color}" data-direction="${direction(impact.score)}">
          ${assetWeather(direction(impact.score))}
          <span class="asset-main">
            <span class="asset-symbol">${escapeHtml(asset.symbol)}</span>
            <span class="asset-name">
              <span class="card-title">${escapeHtml(asset.name)}</span>
              <span class="card-label">${escapeHtml(asset.label)}</span>
            </span>
            <span class="asset-weight">
              <strong>${weight}%</strong>
              <span class="${direction(delta)}">${delta ? `${sign(delta)} п. п.` : "без изменений"}</span>
            </span>
          </span>
          <span class="weight-track"><i style="width:${weight}%"></i></span>
          <span class="asset-impact ${direction(impact.score)}">${escapeHtml(impact.text)} · ${escapeHtml(asset.benchmark)} · модель ${asset.modelWeight}%</span>
        </button>
      `;
    }).join("");
  }

  function variableChain(ids) {
    const chain = new Set(ids);
    let changed = true;
    while (changed) {
      changed = false;
      (state.data.variableLinks || []).forEach((link) => {
        if (chain.has(link.sourceVariableId) && !chain.has(link.targetVariableId)) {
          chain.add(link.targetVariableId);
          changed = true;
        }
      });
    }
    return [...chain];
  }

  function relatedForSelection() {
    const selection = state.selection;
    if (!selection) return { factors: [], variables: [], assets: [] };
    if (selection.type === "factor") {
      const factor = byId(state.data.factors, selection.id);
      const variables = variableChain(factor.variableId ? [factor.variableId] : []);
      return {
        factors: [factor.id],
        variables,
        assets: factor.effective === false || factor.direction === "neutral" || !factor.variableId ? [] : state.data.edges.filter((edge) => variables.includes(edge.variableId) && edge.score !== 0).map((edge) => edge.assetId),
      };
    }
    if (selection.type === "variable") {
      const variables = variableChain([selection.id]);
      return {
        factors: state.data.factors.filter((factor) => factor.variableId === selection.id).map((factor) => factor.id),
        variables,
        assets: state.data.edges.filter((edge) => variables.includes(edge.variableId) && edge.score !== 0).map((edge) => edge.assetId),
      };
    }
    const variables = state.data.edges.filter((edge) => edge.assetId === selection.id && edge.score !== 0).map((edge) => edge.variableId);
    return {
      factors: state.data.factors.filter((factor) => variables.includes(factor.variableId)).map((factor) => factor.id),
      variables,
      assets: [selection.id],
    };
  }

  function updateDetail() {
    const selection = state.selection;
    let detail;
    if (!selection) {
      detail = {
        kicker: "КАК ЧИТАТЬ КАРТУ",
        title: "Выберите любой блок",
        description: "Карта подсветит всю цепочку: от фактора и измеряемой переменной до класса актива.",
        mechanism: "Зелёные связи обозначают поддержку, красные — давление. Отсутствие линии означает отсутствие самостоятельного сигнала.",
        source: "Методика",
        url: "HANDOFF.md",
      };
    } else if (selection.type === "factor") {
      const factor = byId(state.data.factors, selection.id);
      const variable = factor.variableId ? byId(state.data.variables, factor.variableId) : null;
      const variableText = variable ? `Связанная переменная: ${variable.name}.` : `Ожидаемая переменная: ${factor.expectedVariable || "ещё не определена"}. Стрелка к текущим рыночным переменным не строится.`;
      detail = {
        kicker: `${factorKind(factor)} · ${factor.date}`,
        title: factor.title,
        description: factor.description,
        mechanism: `${factor.horizon}. ${variableText} Очки фактора к эффекту переменной не добавляются.`,
        source: factor.source,
        url: factor.url,
      };
    } else if (selection.type === "variable") {
      const variable = byId(state.data.variables, selection.id);
      detail = {
        kicker: `${variable.label} · ПОРОГ ${variable.threshold}`,
        title: variable.effect,
        description: variable.description,
        mechanism: variable.mechanism,
        source: variable.source,
        url: variable.url,
      };
    } else {
      const asset = byId(state.data.assets, selection.id);
      const impacts = state.data.edges.filter((edge) => edge.assetId === asset.id && edge.score !== 0).map((edge) => {
        const variable = byId(state.data.variables, edge.variableId);
        return `${variable.name}: ${edge.rationale} (${sign(edge.score)})`;
      }).join("; ");
      detail = {
        kicker: `${asset.label} · ВЕС ${state.weights[asset.id]}%`,
        title: asset.name,
        description: asset.description,
        mechanism: impacts || "Активных связей на этом срезе нет.",
        source: "Методика карты",
        url: "HANDOFF.md",
      };
    }
    $("#detail-kicker").textContent = detail.kicker;
    $("#detail-title").textContent = detail.title;
    $("#detail-description").textContent = detail.description;
    $("#detail-mechanism").textContent = detail.mechanism;
    $("#detail-source").innerHTML = `${escapeHtml(detail.source)} <span>↗</span>`;
    $("#detail-source").href = detail.url;
  }

  function updateConnectionClasses() {
    const selection = state.selection;
    const related = relatedForSelection();
    $$(".connection-path, .connection-label").forEach((path) => {
      path.classList.remove("is-active", "is-dimmed");
      if (!selection) return;
      let active = false;
      if (path.classList.contains("factor-path")) {
        const variableId = path.dataset.variable;
        active = related.factors.includes(path.dataset.factor) && related.variables.includes(variableId);
      } else if (path.classList.contains("variable-path")) {
        active = related.variables.includes(path.dataset.sourceVariable) && related.variables.includes(path.dataset.targetVariable);
      } else {
        active = related.variables.includes(path.dataset.variable) && related.assets.includes(path.dataset.asset);
      }
      path.classList.add(active ? "is-active" : "is-dimmed");
    });
  }

  function updateSelection() {
    const related = relatedForSelection();
    $$(".map-card").forEach((card) => {
      const { type, id } = card.dataset;
      const selected = state.selection && state.selection.type === type && state.selection.id === id;
      const relatedCard = related[`${type}s`]?.includes(id);
      card.classList.toggle("is-selected", Boolean(selected));
      card.classList.toggle("is-related", Boolean(!selected && relatedCard));
      card.classList.toggle("is-dimmed", Boolean(state.selection && !selected && !relatedCard));
      card.setAttribute("aria-pressed", String(Boolean(selected)));
    });
    updateConnectionClasses();
    updateDetail();
  }

  function pathElement(className, dataset, d) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", className);
    path.setAttribute("d", d);
    const tone = ["positive", "negative", "neutral"].find((item) => className.split(" ").includes(item));
    if (tone) path.setAttribute("marker-end", `url(#weather-arrow-${tone})`);
    Object.entries(dataset).forEach(([key, value]) => { path.dataset[key] = value; });
    return path;
  }

  function arrowMarker(tone) {
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    marker.setAttribute("id", `weather-arrow-${tone}`);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", 8);
    marker.setAttribute("refY", 5);
    marker.setAttribute("markerWidth", 8);
    marker.setAttribute("markerHeight", 8);
    marker.setAttribute("orient", "auto");
    marker.setAttribute("markerUnits", "userSpaceOnUse");
    const arrowhead = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arrowhead.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
    arrowhead.setAttribute("fill", tone === "positive" ? "#72dfd1" : tone === "negative" ? "#ff8b82" : "#8f9fb5");
    marker.append(arrowhead);
    return marker;
  }

  function labelElement(edge, source, target, mapRect) {
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("class", `connection-label ${direction(edge.score)}`);
    label.setAttribute("x", (source.right + target.left) / 2 - mapRect.left);
    label.setAttribute("y", (source.top + source.height / 2 + target.top + target.height / 2) / 2 - mapRect.top - 5);
    label.dataset.variable = edge.variableId;
    label.dataset.asset = edge.assetId;
    label.textContent = sign(edge.score);
    return label;
  }

  function curve(source, target, mapRect) {
    const x1 = source.right - mapRect.left;
    const y1 = source.top + source.height / 2 - mapRect.top;
    const x2 = target.left - mapRect.left;
    const y2 = target.top + target.height / 2 - mapRect.top;
    const bend = Math.max(25, Math.abs(x2 - x1) * .52);
    return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
  }

  function verticalCurve(source, target, mapRect) {
    const x1 = source.left + source.width / 2 - mapRect.left;
    const y1 = source.bottom - mapRect.top;
    const x2 = target.left + target.width / 2 - mapRect.left;
    const y2 = target.top - mapRect.top;
    const bend = Math.max(25, Math.abs(y2 - y1) * .55);
    return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`;
  }

  function variableLabelElement(link, source, target, mapRect) {
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("class", `connection-label variable-path ${link.direction}`);
    label.setAttribute("x", (source.left + target.left) / 2 + source.width / 2 - mapRect.left + 12);
    label.setAttribute("y", (source.bottom + target.top) / 2 - mapRect.top - 4);
    label.dataset.sourceVariable = link.sourceVariableId;
    label.dataset.targetVariable = link.targetVariableId;
    label.textContent = link.label;
    return label;
  }

  function drawConnections() {
    const svg = $("#connections");
    if (!state.data || window.matchMedia("(max-width: 900px)").matches) {
      svg.replaceChildren();
      return;
    }
    const mapRect = $("#impact-map").getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${mapRect.width} ${mapRect.height}`);
    const fragment = document.createDocumentFragment();
    ["positive", "negative", "neutral"].forEach((tone) => fragment.append(arrowMarker(tone)));
    state.data.factors.forEach((factor) => {
      const source = $(`#card-factor-${factor.id}`)?.getBoundingClientRect();
      const target = $(`#card-variable-${factor.variableId}`)?.getBoundingClientRect();
      if (source && target) fragment.append(pathElement(`connection-path factor-path ${factor.direction}`, {
        factor: factor.id, variable: factor.variableId,
      }, curve(source, target, mapRect)));
    });
    (state.data.variableLinks || []).forEach((link) => {
      const source = $(`#card-variable-${link.sourceVariableId}`)?.getBoundingClientRect();
      const target = $(`#card-variable-${link.targetVariableId}`)?.getBoundingClientRect();
      if (!source || !target) return;
      fragment.append(pathElement(`connection-path variable-path ${link.direction}`, {
        sourceVariable: link.sourceVariableId, targetVariable: link.targetVariableId,
      }, verticalCurve(source, target, mapRect)));
      fragment.append(variableLabelElement(link, source, target, mapRect));
    });
    state.data.edges.forEach((edge) => {
      if (edge.score === 0) return;
      const source = $(`#card-variable-${edge.variableId}`)?.getBoundingClientRect();
      const target = $(`#card-asset-${edge.assetId}`)?.getBoundingClientRect();
      if (!source || !target) return;
      fragment.append(pathElement(`connection-path ${direction(edge.score)}`, {
        variable: edge.variableId, asset: edge.assetId,
      }, curve(source, target, mapRect)));
      fragment.append(labelElement(edge, source, target, mapRect));
    });
    svg.replaceChildren(fragment);
    updateConnectionClasses();
  }

  function selectCard(type, id) {
    state.selection = { type, id };
    updateSelection();
  }

  function bindMap() {
    $("#impact-map").addEventListener("click", (event) => {
      const card = event.target.closest(".map-card");
      if (card) selectCard(card.dataset.type, card.dataset.id);
    });
    $("#reset-selection").addEventListener("click", () => {
      state.selection = null;
      updateSelection();
    });
  }

  function totalWeights() {
    return Object.values(state.weights).reduce((sum, value) => sum + value, 0);
  }

  function updateWeightTotal() {
    const total = totalWeights();
    $("#weight-total").textContent = `${total}%`;
    $("#total-ring").style.setProperty("--total-angle", `${Math.min(total, 100) * 3.6}deg`);
    $("#total-ring").classList.toggle("is-invalid", total !== 100);
    const status = $("#decision-status");
    status.className = `decision-status ${total === 100 ? "" : "error"}`;
    status.textContent = total === 100 ? "Баланс соблюдён. Можно фиксировать решение." : `До баланса: ${sign(100 - total)} п. п.`;
  }

  function renderWeightList() {
    $("#weight-list").innerHTML = state.data.assets.map((asset) => `
      <div class="weight-row" style="--asset-color:${asset.color}">
        <div class="weight-asset"><span class="asset-symbol">${escapeHtml(asset.symbol)}</span><span>${escapeHtml(asset.name)}</span></div>
        <input type="range" min="0" max="100" step="1" value="${state.weights[asset.id]}" data-weight-range="${asset.id}" aria-label="Вес ${escapeHtml(asset.name)}">
        <div class="weight-control">
          <button type="button" data-weight-id="${asset.id}" data-delta="-1" aria-label="Уменьшить вес ${escapeHtml(asset.name)}">−</button>
          <output data-weight-output="${asset.id}">${state.weights[asset.id]}%</output>
          <button type="button" data-weight-id="${asset.id}" data-delta="1" aria-label="Увеличить вес ${escapeHtml(asset.name)}">+</button>
        </div>
      </div>
    `).join("");
    updateWeightTotal();
  }

  function openPortfolio() {
    renderWeightList();
    const dialog = $("#portfolio-dialog");
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function bindPortfolio() {
    const press = (element, handler) => {
      element.addEventListener("pointerup", (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        handler(event);
      });
      element.addEventListener("click", (event) => {
        if (event.detail === 0) handler(event);
      });
    };
    ["#open-portfolio", "#open-portfolio-secondary"].forEach((selector) => press($(selector), openPortfolio));
    press($("#close-portfolio"), () => $("#portfolio-dialog").close());
    $("#portfolio-dialog").addEventListener("click", (event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.currentTarget.close();
    });
    $("#weight-list").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-weight-id]");
      if (!button) return;
      const id = button.dataset.weightId;
      state.weights[id] = Math.max(0, Math.min(100, state.weights[id] + Number(button.dataset.delta)));
      renderWeightList();
    });
    $("#weight-list").addEventListener("input", (event) => {
      const input = event.target.closest("input[data-weight-range]");
      if (!input) return;
      const id = input.dataset.weightRange;
      state.weights[id] = Number(input.value);
      $(`[data-weight-output="${id}"]`).textContent = `${input.value}%`;
      updateWeightTotal();
    });
    $("#reset-weights").addEventListener("click", () => {
      state.weights = modelWeights();
      renderWeightList();
    });
    $("#save-decision").addEventListener("click", () => {
      if (totalWeights() !== 100) {
        $("#decision-status").className = "decision-status error";
        $("#decision-status").textContent = "Сумма весов должна быть ровно 100%.";
        return;
      }
      const decision = { date: state.data.meta.date, savedAt: new Date().toISOString(), weights: { ...state.weights } };
      let saved = true;
      try { localStorage.setItem(storageKey, JSON.stringify(decision)); }
      catch (_) { saved = false; }
      renderAssets();
      drawConnections();
      updateSelection();
      $("#portfolio-dialog").close();
      const status = $("#decision-status");
      status.className = "decision-status success";
      status.textContent = saved ? "Решение сохранено на этом устройстве." : "Решение применено в этой сессии.";
    });
  }

  async function init() {
    try {
      const [response, svetResponse] = await Promise.all([
        fetch("data.json", { cache: "no-store" }),
        fetch("svet.json", { cache: "no-store" }),
      ]);
      if (!response.ok || !svetResponse.ok) throw new Error(`HTTP ${response.status}/${svetResponse.status}`);
      [state.data, state.svet] = await Promise.all([response.json(), svetResponse.json()]);
      const saved = readDecision();
      state.weights = saved ? saved.weights : modelWeights();
      $("#signal-count").textContent = state.data.variables.filter((item) => item.status === "active").length;
      $("#neutral-count").textContent = state.data.variables.filter((item) => item.status === "neutral").length;
      renderMeta();
      renderDrivers();
      renderVariables();
      renderAssets();
      renderRateOutlook();
      bindMap();
      bindPortfolio();
      state.selection = null;
      updateSelection();
      requestAnimationFrame(() => requestAnimationFrame(drawConnections));
      if (typeof ResizeObserver === "function") new ResizeObserver(drawConnections).observe($("#impact-map"));
      else window.addEventListener("resize", drawConnections);
      window.addEventListener("resize", drawConnections);
    } catch (error) {
      $("#impact-map").innerHTML = `<div class="empty-state">Не удалось загрузить данные карты: ${escapeHtml(error.message)}. Откройте страницу через HTTP-сервер.</div>`;
      $("#detail-panel").hidden = true;
    }
  }

  init();
})();
