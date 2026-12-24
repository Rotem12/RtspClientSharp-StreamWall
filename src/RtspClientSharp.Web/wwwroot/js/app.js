import { StreamPlayer } from "./stream-player.js?v=3";
import { arrange, aspectRatio, fit, fromGeometry, gridBox, gridTiles, nearest, resize, snap, snapLayouts, toGeometry } from "./layout.js?v=3";

const state = {
  wallId: getWallId(),
  wall: null,
  mode: "wall",
  inspectorTarget: null,
  positioning: false,
  savingPlacement: false,
  polling: false,
  sessionGeneration: 0,
  selectedTileId: null,
  messages: {},
  locale: localStorage.getItem("stream-wall-locale") || "en",
  auth: { enabled: false, authenticated: true },
  session: { editor: true, editorProtectionEnabled: false },
  players: new Map(),
  statusByTile: new Map(),
  testResults: new Map(),
  tileDrafts: new Map(),
  wallDraft: null,
  toastTimer: null,
  statusTimer: null
};

const missingLocaleKeys = new Set();
let activeColorPicker = null;
let colorPickerElement = null;

const iconPaths = {
  wall: '<rect class="icon-body" x="3" y="4" width="18" height="16" rx="1"></rect><path class="icon-grid" d="M3 9h18M9 4v16M15 4v16"></path>',
  edit: '<path class="icon-body" d="M4 17.5V20h2.5L18.8 7.7a1.8 1.8 0 0 0-2.5-2.5L4 17.5Z"></path><path class="icon-detail" d="m14.8 6.2 2.5 2.5"></path>',
  settings: '<path class="icon-hole" d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"></path><path class="icon-gear" d="m19.4 13.7 1.2.9-1.6 2.7-1.4-.6a7.3 7.3 0 0 1-1.8 1l-.2 1.6h-3.2l-.2-1.6a7.3 7.3 0 0 1-1.8-1l-1.4.6-1.6-2.7 1.2-.9a7.5 7.5 0 0 1 0-2.1l-1.2-.9 1.6-2.7 1.4.6a7.3 7.3 0 0 1 1.8-1l.2-1.6h3.2l.2 1.6a7.3 7.3 0 0 1 1.8 1l1.4-.6 1.6 2.7-1.2.9a7.5 7.5 0 0 1 0 2.1Z"></path>',
  plus: '<path class="icon-glyph" d="M12 5v14M5 12h14"></path>',
  refresh: '<path class="icon-refresh-top" d="M20 11a8 8 0 0 0-14.7-4L4 9"></path><path class="icon-refresh-top" d="M4 4v5h5"></path><path class="icon-refresh-bottom" d="M4 13a8 8 0 0 0 14.7 4L20 15"></path><path class="icon-refresh-bottom" d="M20 20v-5h-5"></path>',
  close: '<path class="icon-glyph" d="m6 6 12 12M18 6 6 18"></path>',
  trash: '<path class="icon-lid" d="M4 7h16"></path><path class="icon-body" d="M10 11v5M14 11v5M6 7l1 13h10l1-13"></path><path class="icon-handle" d="M9 7V4h6v3"></path>',
  check: '<path class="icon-glyph" d="m5 12 4 4L19 6"></path>',
  layoutOne: '<rect class="icon-cell" x="4" y="4" width="16" height="16"></rect>',
  layoutTwo: '<rect class="icon-cell" x="4" y="4" width="7" height="7"></rect><rect class="icon-cell" x="13" y="4" width="7" height="7"></rect><rect class="icon-cell" x="4" y="13" width="7" height="7"></rect><rect class="icon-cell" x="13" y="13" width="7" height="7"></rect>',
  layoutThree: '<path class="icon-cells" d="M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z"></path>',
  layoutFour: `<path fill="currentColor" stroke="none" shape-rendering="crispEdges" d="${Array.from({ length: 16 },
    (_, i) => `M${2 + (i % 4) * 5.5} ${2 + Math.floor(i / 4) * 5.5}h3.5v3.5h-3.5z`).join("")}"></path>`,
  layoutFocus: '<rect class="icon-primary-cell" x="3" y="3" width="13" height="13"></rect><path class="icon-secondary-cells" d="M18 7h3v3M18 14h3v3M18 10v4"></path>',
  layoutTwoPlusOne: '<rect class="icon-primary-cell" x="4" y="4" width="16" height="7"></rect><rect class="icon-cell" x="4" y="13" width="7" height="7"></rect><rect class="icon-cell" x="13" y="13" width="7" height="7"></rect>',
  layoutCustom: '<path class="icon-cells" d="M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z"></path><path class="icon-grid" d="M11 4v16M4 11h16"></path>',
  video: '<rect class="icon-body" x="3" y="5" width="18" height="14" rx="1"></rect><path class="icon-play" d="m10 9 5 3-5 3V9Z"></path>',
  link: '<path class="icon-link-first" d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"></path><path class="icon-link-second" d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"></path>',
  save: '<path class="icon-body" d="M5 4h12l2 2v14H5z"></path><path class="icon-detail" d="M8 4v6h8V4M8 20v-6h8v6"></path>',
  move: '<path class="icon-axes" d="M12 3v18M3 12h18"></path><path class="icon-arrows" d="m8 7 4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4"></path>',
  resize: '<path class="icon-corners" d="M5 5h6M5 5v6M19 19h-6M19 19v-6"></path><path class="icon-diagonals" d="m5 5 6 6M19 19l-6-6"></path>',
  lock: '<rect class="icon-body" x="5" y="10" width="14" height="10" rx="1"></rect><path class="icon-shackle" d="M8 10V7a4 4 0 0 1 8 0v3"></path>',
  logout: '<path class="icon-body" d="M10 4H4v16h6"></path><path class="icon-arrow" d="M9 12h12m-5-5 5 5-5 5"></path>',
  unlock: '<rect class="icon-body" x="5" y="10" width="14" height="10" rx="1"></rect><path class="icon-shackle" d="M8 10V7a4 4 0 0 1 7-2"></path>',
  upload: '<path class="icon-arrow" d="M12 16V4M7 9l5-5 5 5"></path><path class="icon-tray" d="M5 14v5h14v-5"></path>',
  download: '<path class="icon-arrow" d="M12 4v12M7 11l5 5 5-5"></path><path class="icon-tray" d="M5 19h14"></path>',
  circle: '<circle class="icon-glyph" cx="12" cy="12" r="8"></circle>'
};

const iconAliases = {
  "layout-one": "layoutOne",
  "layout-two": "layoutTwo",
  "layout-three": "layoutThree",
  "layout-four": "layoutFour",
  "layout-focus": "layoutFocus",
  "layout-two-plus-one": "layoutTwoPlusOne",
  "layout-custom": "layoutCustom"
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  wireStaticActions();
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("online", resumePlayers);
  window.addEventListener("offline", suspendPlayers);

  try {
    await loadLocale(state.locale);
    await loadAuth();
    if (!state.auth.authenticated) return;
    await loadSession();
    await loadWall();
    state.statusTimer = window.setInterval(refreshStatuses, 5000);
  } catch (error) {
    console.error(error);
    showToast(t("messages.loadFailed"));
  }
}

function wireStaticActions() {
  renderLayoutPresets();
  new ResizeObserver(() => layoutTiles()).observe(document.getElementById("wall-canvas"));
  document.addEventListener("pointerdown", event => {
    const toolbar = document.querySelector(".topbar");
    if (event.target.closest(".toolbar-edge") && event.pointerType !== "mouse")
      toolbar.classList.add("touch-open");
    else if (!toolbar.contains(event.target)) toolbar.classList.remove("touch-open");
  });
  document.getElementById("layout-strip").addEventListener("wheel", event => {
    if (event.deltaY && event.currentTarget.scrollWidth > event.currentTarget.clientWidth) {
      event.currentTarget.scrollLeft += event.deltaY;
      event.preventDefault();
    }
  }, { passive: false });

  document.querySelectorAll("button[data-mode]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.mode === "edit" && state.session.editor)
        state.inspectorTarget = null;
      setMode(button.dataset.mode);
    });
  });

  document.getElementById("web-settings")?.addEventListener("click", () => {
    state.inspectorTarget = state.session.editor ? "wall" : "access";
    setMode("edit");
  });
  document.getElementById("lock-editor")?.addEventListener("click", lockEditor);
  document.getElementById("logout-access")?.addEventListener("click", logoutAccess);
  document.getElementById("access-login-form")?.addEventListener("submit", event => {
    event.preventDefault();
    loginAccess(new FormData(event.currentTarget));
  });

  document.getElementById("add-video")?.addEventListener("click", addVideo);
  document.getElementById("refresh-wall")?.addEventListener("click", async () => {
    try {
      await loadSession();
      await loadWall({ renderPage: false, refresh: false });
      discardEditorDrafts();
      render();
      await refreshStatuses();
      showToast(t("messages.refreshed"));
    } catch (error) {
      showToast(errorMessage(error, t("messages.loadFailed")));
    }
  });
  document.getElementById("save-layout")?.addEventListener("click", saveLayoutPreset);
  document.getElementById("export-layouts")?.addEventListener("click", exportSavedLayouts);
  document.getElementById("import-layouts")?.addEventListener("click", () => {
    document.getElementById("import-layouts-file")?.click();
  });
  document.getElementById("import-layouts-file")?.addEventListener("change", importSavedLayouts);

  document.querySelectorAll("[data-layout]").forEach(button => {
    button.addEventListener("click", () => applyLayout(button.dataset.layout));
  });
}

async function loadLocale(locale) {
  const requested = locale || "en";
  const fallbackResponse = await fetch("/locales/en.json", { cache: "no-store" });
  if (!fallbackResponse.ok)
    throw new Error(`English locale returned ${fallbackResponse.status}`);
  const fallback = await fallbackResponse.json();

  try {
    if (requested === "en") {
      state.messages = fallback;
    } else {
      const response = await fetch(`/locales/${encodeURIComponent(requested)}.json`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Locale ${requested} returned ${response.status}`);
      state.messages = mergeLocale(fallback, await response.json());
    }
    state.locale = requested;
  } catch (error) {
    if (requested !== "en") {
      state.messages = fallback;
      state.locale = "en";
      showToast(t("messages.localeFallback"));
    } else {
      throw error;
    }
  }

  applyLabels(document);
}

function mergeLocale(fallback, selected) {
  if (!selected || typeof selected !== "object" || Array.isArray(selected))
    return fallback;

  const merged = { ...fallback };
  Object.entries(selected).forEach(([key, value]) => {
    if (value && typeof value === "object" && !Array.isArray(value) &&
        fallback[key] && typeof fallback[key] === "object" && !Array.isArray(fallback[key]))
      merged[key] = mergeLocale(fallback[key], value);
    else
      merged[key] = value;
  });
  return merged;
}

async function loadAuth() {
  const response = await fetch("/api/auth/session", { cache: "no-store" });
  if (!response.ok) throw await createApiError(response);
  state.auth = await response.json();
  updateAccessGate();
}

function updateAccessGate() {
  const locked = state.auth.enabled && !state.auth.authenticated;
  const readOnly = !!state.auth.readOnly;
  if (readOnly && state.mode === "edit") state.mode = "wall";
  document.querySelectorAll('[data-mode="edit"]').forEach(button => { button.hidden = readOnly; });
  for (const id of ["web-settings", "add-video", "lock-editor"])
    document.getElementById(id)?.toggleAttribute("hidden", readOnly);
  document.querySelector(".topbar").hidden = locked;
  document.getElementById("wall-body").hidden = locked;
  document.getElementById("access-gate").hidden = !locked;
  const logout = document.getElementById("logout-access");
  if (logout) logout.hidden = !state.auth.enabled || !state.auth.authenticated;
  if (locked) {
    window.setTimeout(() => document.getElementById("access-token")?.focus(), 0);
  }
}

function showAccessGate(message = "") {
  if (!state.auth.enabled) return;
  state.auth.authenticated = false;
  state.sessionGeneration++;
  clearInterval(state.statusTimer);
  state.statusTimer = null;
  state.cancelInteraction?.();
  closeColorPicker();
  stopPlayers();
  discardEditorDrafts();
  state.wall = null;
  state.mode = "wall";
  state.inspectorTarget = null;
  state.selectedTileId = null;
  state.session = { editor: false, editorProtectionEnabled: false };
  state.statusByTile.clear();
  document.getElementById("access-login-form").reset();
  for (const id of ["wall-name", "saved-layouts", "wall-canvas", "inspector"])
    document.getElementById(id).replaceChildren();
  document.getElementById("app").classList.remove("auto-hide");
  document.querySelector(".topbar").classList.remove("touch-open");
  updateAccessGate();
  const errorElement = document.getElementById("access-login-error");
  if (errorElement) {
    errorElement.textContent = message;
    errorElement.hidden = !message;
  }
}

async function loginAccess(form) {
  const button = document.querySelector("#access-login-form button[type=submit]");
  const errorElement = document.getElementById("access-login-error");
  if (button) button.disabled = true;
  if (errorElement) errorElement.hidden = true;

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: String(form.get("token") || "") })
    });
    if (!response.ok) throw await createApiError(response);
    state.auth = await response.json();
    document.getElementById("access-login-form").reset();
    await loadSession();
    updateAccessGate();
    await loadWall();
    if (!state.statusTimer) state.statusTimer = window.setInterval(refreshStatuses, 5000);
  } catch (error) {
    console.error(error);
    if (errorElement) {
      errorElement.textContent = errorMessage(error, t("messages.authFailed"));
      errorElement.hidden = false;
    }
  } finally {
    if (button) button.disabled = false;
  }
}

async function logoutAccess() {
  try {
    const response = await fetch("/api/auth/session", { method: "DELETE" });
    if (!response.ok) throw await createApiError(response);
    state.auth = await response.json();
    showAccessGate();
    showToast(t("messages.signedOut"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function loadWall({ renderPage = true, refresh = true } = {}) {
  const wall = await api(`/api/walls/${encodeURIComponent(state.wallId)}`);
  state.wall = wall;
  state.testResults = new Map([...state.testResults].filter(([tileId]) =>
    wall.tiles.some(tile => tile.id === tileId)));
  if (!state.selectedTileId || !wall.tiles.some(tile => tile.id === state.selectedTileId))
    state.selectedTileId = wall.tiles[0]?.id || null;
  state.locale = wall.locale || state.locale || "en";
  if (renderPage) render();
  if (refresh) await refreshStatuses();
  return wall;
}

async function loadSession() {
  state.session = await api(`/api/walls/${encodeURIComponent(state.wallId)}/session`);
}

function render({ preserveCanvas = false } = {}) {
  if (!state.wall) return;

  const app = document.getElementById("app");
  const wall = getWallRenderValues();
  applyWallSurface(wall);
  app.dataset.mode = state.mode;
  updateWallHeader(wall);

  document.getElementById("layout-strip").hidden = !state.session.editor || !!state.auth.readOnly;
  document.getElementById("add-video").hidden = !state.session.editor || !!state.auth.readOnly;
  const lockButton = document.getElementById("lock-editor");
  if (lockButton) lockButton.hidden = !!state.auth.readOnly || !(state.session.editorProtectionEnabled && state.session.editor);
  renderSavedLayouts();
  document.querySelectorAll("button[data-mode]").forEach(button => {
    const active = button.dataset.mode === state.mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-layout]").forEach(button => {
    const active = button.dataset.layout === wall.layoutPreset;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  if (!preserveCanvas || !patchCanvas(wall)) renderCanvas();
  renderInspector();
  applyLabels(document);
}

function getWallRenderValues() {
  const wall = { ...state.wall, ...(state.wallDraft || {}) };
  const columns = clamp(Math.trunc(Number(wall.gridColumns)) || state.wall.gridColumns, 1, 12);
  const rows = clamp(Math.trunc(Number(wall.gridRows)) || state.wall.gridRows, 1, 12);
  const tileGap = Number(wall.tileGap);
  wall.gridColumns = columns;
  wall.gridRows = rows;
  wall.tileGap = Number.isFinite(tileGap) ? clamp(tileGap, 0, 64) : 5;
  if (!isFreeformWall(wall) && (columns !== state.wall.gridColumns || rows !== state.wall.gridRows))
    wall.layoutPreset = "custom";
  return wall;
}

function applyWallSurface(wall) {
  const app = document.getElementById("app");
  const theme = getThemeSurface(wall);
  document.documentElement.style.colorScheme = theme.colorScheme;
  app.style.colorScheme = theme.colorScheme;
  [document.documentElement, app].forEach(element => {
    element.style.setProperty("--wall-bg", theme.backgroundColor);
    element.style.setProperty("--wall-text", theme.foregroundColor);
    element.style.setProperty("--wall-shell", theme.panelColor);
    element.style.setProperty("--wall-panel", theme.panelColor);
    element.style.setProperty("--wall-panel-strong", theme.panelStrongColor);
    element.style.setProperty("--wall-line", theme.lineColor);
    element.style.setProperty("--wall-muted", theme.mutedColor);
    element.style.setProperty("--wall-accent", theme.accentColor);
    element.style.setProperty("--wall-focus", theme.focusColor);
  });
  document.documentElement.lang = wall.locale || state.locale || "en";
  return theme;
}

function updateWallHeader(wall) {
  document.getElementById("wall-name").textContent = wall.name;
  document.getElementById("app").classList.toggle("auto-hide", Boolean(wall.autoHideToolbar));
}

function renderSavedLayouts() {
  const container = document.getElementById("saved-layouts");
  if (!container) return;
  const presets = state.wall?.presets || [];
  container.setAttribute("aria-label", t("labels.savedLayouts"));
  container.innerHTML = presets.map(preset => `<div class="saved-layout">
    <button class="preset-button" type="button" data-preset-id="${escapeAttribute(preset.id)}" aria-pressed="false">${escapeHtml(preset.name)}</button>
    <button class="icon-button preset-delete" type="button" data-preset-delete="${escapeAttribute(preset.id)}" data-label-key="actions.delete" data-tooltip-key="tooltips.deletePreset"><span data-icon="trash" aria-hidden="true"></span></button>
  </div>`).join("");
  applyLabels(container);
  container.querySelectorAll("[data-preset-id]").forEach(button => {
    button.addEventListener("click", () => applySavedLayout(button.dataset.presetId));
  });
  container.querySelectorAll("[data-preset-delete]").forEach(button => {
    button.addEventListener("click", () => deleteSavedLayout(button.dataset.presetDelete));
  });
}

function renderCanvas() {
  stopPlayers();
  const canvas = document.getElementById("wall-canvas");
  canvas.replaceChildren();
  patchCanvas();
}

function patchCanvas(wall = getWallRenderValues()) {
  const canvas = document.getElementById("wall-canvas");
  if (!canvas || !state.wall) return false;

  const editorMode = state.mode === "edit" && state.session.editor;
  const visibleTiles = getVisibleTiles(wall);
  if (!visibleTiles.some(tile => tile.id === state.selectedTileId) && !state.wallDraft) {
    state.selectedTileId = visibleTiles[0]?.id || null;
    if (!state.selectedTileId && state.inspectorTarget === "tile") state.inspectorTarget = null;
  }

  applyCanvasLayout(canvas, wall, editorMode);
  canvas.setAttribute("aria-label", wall.name);

  const existingTiles = [...canvas.querySelectorAll(".stream-tile")];
  const existingById = new Map(existingTiles.map(element => [element.dataset.tileId, element]));
  const visibleIds = new Set(visibleTiles.map(tile => tile.id));
  existingTiles.forEach(tileElement => {
    if (visibleIds.has(tileElement.dataset.tileId)) return;
    const player = state.players.get(tileElement.dataset.tileId);
    player?.stop();
    state.players.delete(tileElement.dataset.tileId);
    tileElement.remove();
  });

  visibleTiles.forEach((tile, index) => {
    let tileElement = existingById.get(tile.id);
    if (!tileElement) {
      const template = document.createElement("template");
      template.innerHTML = renderTile(tile);
      tileElement = template.content.firstElementChild;
      if (!tileElement) return;
      renderIcons(tileElement);
      wireTileElement(tileElement, tile);
    }
    const current = state.players.get(tile.id);
    if (current && sourceConfigKey(current.tile) !== sourceConfigKey(tile)) {
      current.stop();
      state.players.delete(tile.id);
      state.testResults.delete(tile.id);
      delete tileElement.dataset.sourceRatio;
    }
    if (!state.players.has(tile.id)) startTilePlayer(tileElement, tile);
    const anchor = canvas.children[index] || null;
    if (anchor !== tileElement)
      canvas.insertBefore(tileElement, anchor);
    updateTileElement(tileElement, tile, wall);
    syncTileEditorChrome(tileElement, editorMode);
  });
  layoutTiles(wall);
  updateTileSelection();
  return true;
}

function applyCanvasLayout(canvas, wall, editorMode) {
  const freeform = isFreeformWall(wall);
  canvas.classList.toggle("is-editing", editorMode);
  canvas.classList.toggle("is-freeform", freeform);
  canvas.style.gap = freeform ? "0px" : wall.tileGap + "px";
}

function layoutContext(wall) {
  const canvas = document.getElementById("wall-canvas");
  const bounds = { x: 0, y: 0, width: canvas.clientWidth, height: canvas.clientHeight };
  const items = getVisibleTiles(wall).map((base, index) => {
    const element = canvas.children[index];
    const tile = getTileRenderValues(base, wall);
    const ratio = aspectRatio(tile, Number(element?.dataset.sourceRatio));
    return { base: wall.tiles[index], tile, element, ratio };
  });
  return { items, bounds };
}

function drawRect(element, rect) {
  // Round shared edges consistently, avoiding subpixel overlaps between neighbors.
  const pixel = value => Math.round(value + 1e-7);
  const left = pixel(rect.x);
  const top = pixel(rect.y);
  Object.assign(element.style, {
    left: left + "px", top: top + "px",
    width: pixel(rect.x + rect.width) - left + "px",
    height: pixel(rect.y + rect.height) - top + "px"
  });
}

function layoutTiles(wall = state.wall && getWallRenderValues()) {
  if (!wall || state.positioning) return;
  const { items, bounds } = layoutContext(wall);
  if (!bounds.width || !bounds.height) return;
  const freeform = isFreeformWall(wall);
  const gap = Math.min(wall.tileGap, bounds.width / wall.gridColumns, bounds.height / wall.gridRows);
  const boxes = freeform ? arrange(items, bounds) : items.map(({ tile, ratio }) =>
    fit(gridBox(bounds, wall.gridColumns, wall.gridRows, tile.column, tile.row,
      tile.columnSpan, tile.rowSpan, gap), ratio, true));
  items.forEach(({ element, ratio }, index) => {
    if (!element) return;
    if (ratio) element.style.setProperty("--ratio", ratio);
    else element.style.removeProperty("--ratio");
    drawRect(element, boxes[index]);
  });
  return boxes;
}

function wireTileElement(tileElement, tile) {
  if (!tile) return;
  const tileId = tileElement.dataset.tileId;
  tileElement.addEventListener("pointerdown", event => {
    if (state.mode !== "edit" || !state.session.editor || document.fullscreenElement) return;
    const action = event.target.closest("[data-action]")?.dataset.action;
    beginTilePointer(event, tileElement, action || "move");
  });
  tileElement.addEventListener("click", event => {
    if (state.positioning || state.savingPlacement || event.target.closest("button")) return;
    state.selectedTileId = tileId;
    state.inspectorTarget = "tile";
    updateTileSelection();
    if (state.mode === "edit" && !document.fullscreenElement) renderInspector();
  });
  function toggleFullscreen() {
    const action = document.fullscreenElement ? document.exitFullscreen() : tileElement.requestFullscreen?.();
    action?.catch(error => console.debug("Fullscreen unavailable", error));
  }
  tileElement.addEventListener("keydown", event => {
    if (event.target !== tileElement || event.repeat || state.positioning || state.savingPlacement) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (state.mode === "edit" && !document.fullscreenElement) tileElement.click();
    else toggleFullscreen();
  });
  tileElement.addEventListener("dblclick", event => {
    if (state.positioning || state.savingPlacement || event.target.closest("button, .region-layer")) return;
    toggleFullscreen();
  });

}

function getTileRenderValues(tile, wall = state.wall) {
  const draft = state.tileDrafts.get(tile.id) || {};
  const view = { ...tile };
  ["title", "protocol", "region", "zoom", "column", "row", "columnSpan", "rowSpan", "aspect", "useWallAspect",
    "sizeUnit", "x", "y", "width", "height", "borderWidth", "borderColor", "showTitle", "titleBar", "useWallTitle",
    "titleBackground", "titleBackgroundColor"]
    .forEach(name => {
      if (Object.prototype.hasOwnProperty.call(draft, name)) view[name] = draft[name];
    });

  const columns = Math.max(1, Number(wall?.gridColumns) || 1);
  const rows = Math.max(1, Number(wall?.gridRows) || 1);
  view.column = clamp(Number(view.column) || 0, 0, columns - 1);
  view.row = clamp(Number(view.row) || 0, 0, rows - 1);
  view.columnSpan = clamp(Number(view.columnSpan) || 1, 1, columns - view.column);
  view.rowSpan = clamp(Number(view.rowSpan) || 1, 1, rows - view.row);
  view.sizeUnit = view.sizeUnit === "pixels" ? "pixels" : "percent";
  const defaults = defaultTileGeometry(view, wall);
  view.x = geometryNumber(view.x, defaults.x);
  view.y = geometryNumber(view.y, defaults.y);
  view.width = geometryNumber(view.width, defaults.width);
  view.height = geometryNumber(view.height, defaults.height);
  normalizeClientGeometry(view);
  view.borderWidth = clamp(Number(view.borderWidth) || 0, 0, 24);
  if (view.useWallAspect || wall.resetAspectOverrides) view.aspect = wall.aspect;
  if (view.useWallTitle || wall.resetTitleOverrides) {
    view.showTitle = wall.titleDisplay !== "none";
    view.titleBar = wall.titleDisplay === "bar";
  }
  return view;
}

function applyTileStyle(tileElement, tile) {
  tileElement.style.setProperty("--tile-border", safeColor(tile.borderColor, "#e7a346"));
  tileElement.style.setProperty("--tile-border-width", `${tile.borderWidth}px`);
  const titleBackground = tile.showTitle ? getTileTitleBackground(tile) : "transparent";
  tileElement.style.setProperty("--tile-title-background", titleBackground);
  tileElement.style.setProperty("--tile-title-color", getColorLuminance(titleBackground) < 0.18 ? "#fff" : "#000");
  const region = tile.region || { x: 0, y: 0, width: 1, height: 1 };
  const zoom = clamp(Number(tile.zoom) || 1, 1, 10);
  const width = region.width / zoom;
  const height = region.height / zoom;
  const x = region.x + (region.width - width) / 2;
  const y = region.y + (region.height - height) / 2;
  tileElement.style.setProperty("--tile-object-fit", !tile.region && tile.aspect === "cover" ? "cover" : "fill");
  tileElement.style.setProperty("--crop", tile.region || zoom !== 1
    ? `scale(${1 / width}, ${1 / height}) translate(${-x * 100}%, ${-y * 100}%)`
    : "none");
}

function getTileTitleBackground(tile) {
  return tile.titleBackground === "customColor"
    ? safeColor(tile.titleBackgroundColor, tile.borderColor)
    : tile.titleBackground === "transparent" ? "transparent" : safeColor(tile.borderColor, "#e7a346");
}

function updateTileElement(tileElement, baseTile, wall = state.wall) {
  if (!tileElement || !baseTile) return;
  const tile = getTileRenderValues(baseTile, wall);
  applyTileStyle(tileElement, tile);
  tileElement.setAttribute("aria-label", tile.title || t("labels.video"));
  tileElement.setAttribute("aria-selected", String(tile.id === state.selectedTileId));

  const titleElement = tileElement.querySelector(".tile-title");
  if (tile.showTitle) {
    const title = titleElement || document.createElement("div");
    title.className = tile.titleBackground === "transparent" ? "tile-title is-transparent" : "tile-title";
    title.classList.toggle("is-bar", tile.titleBar);
    title.innerHTML = "<span></span>";
    title.querySelector("span").textContent = tile.title || t("labels.video");
    if (!titleElement) tileElement.append(title);
  } else {
    titleElement?.remove();
  }

  const player = state.players.get(tile.id);
  setVisualTileStatus(tileElement, player?.reportedState, player?.localErrorDetail);
}

function syncTileEditorChrome(tileElement, editorMode) {
  const moveHandle = tileElement.querySelector("[data-action=move]");
  const resizeHandle = tileElement.querySelector("[data-action=resize]");
  if (!editorMode) {
    moveHandle?.remove();
    resizeHandle?.remove();
    return;
  }

  if (!moveHandle)
    tileElement.insertAdjacentHTML("afterbegin", `<button class="tile-edit-handle tile-drag-handle" type="button" data-action="move" data-label-key="actions.moveTile" data-tooltip-key="tooltips.moveTile"><span data-icon="move" aria-hidden="true"></span></button>`);
  if (!resizeHandle)
    tileElement.insertAdjacentHTML("beforeend", `<button class="tile-edit-handle tile-resize-handle" type="button" data-action="resize" data-label-key="actions.resizeTile" data-tooltip-key="tooltips.resizeTile"><span data-icon="resize" aria-hidden="true"></span></button>`);
  const handlesWereAdded = !moveHandle || !resizeHandle;
  if (handlesWereAdded) {
    applyLabels(tileElement);
  }
}

function hasConfiguredSource(tile) {
  return Boolean(tile?.enabled && (state.auth.readOnly || (tile?.host && Number(tile?.port) > 0)));
}

function startTilePlayer(tileElement, tile) {
  if (!tileElement || !tile || !hasConfiguredSource(tile)) return;
  const tileId = tile.id;
  const player = new StreamPlayer({
    tile, t, host: tileElement.querySelector(".media-slot"),
    loadCapabilities: signal => api(`/api/streams/${encodeURIComponent(state.wallId)}/${encodeURIComponent(tileId)}/capabilities`,
      { cache: "no-store", signal }),
    onStatus: status => {
      if (tileElement.isConnected) setVisualTileStatus(tileElement, status.state, status.detail);
    },
    onResolution: ratio => {
      if (tileElement.dataset.sourceRatio === String(ratio)) return;
      tileElement.dataset.sourceRatio = ratio;
      layoutTiles();
    }
  });
  state.players.set(tileId, player);
}

function sourceConfigKey(tile) {
  return JSON.stringify([tile?.sourceRevision, tile?.enabled, tile?.protocol, tile?.host, tile?.port, tile?.path,
    tile?.username, tile?.hasPassword, tile?.credentialReference, tile?.transport, tile?.codec,
    tile?.h264SpsPpsBase64, tile?.h265VpsSpsPpsBase64]);
}

function renderTile(tile) {
  return `<article class="stream-tile" tabindex="0" role="button" data-tile-id="${escapeAttribute(tile.id)}">
    <div class="media-slot"></div>
    <div class="tile-status"></div>
  </article>`;
}

function tilePlacement(tile, wall = state.wall) {
  const view = getTileRenderValues(tile, wall);
  return {
    column: view.column,
    row: view.row,
    columnSpan: view.columnSpan,
    rowSpan: view.rowSpan
  };
}

function setTilePlacement(tile, placement) {
  Object.assign(tile, placement);
}

function setTileGeometry(tile, geometry) {
  Object.assign(tile, geometry);
  normalizeClientGeometry(tile);
  const draft = state.tileDrafts.get(tile.id);
  if (draft) for (const name of geometryFields) delete draft[name];
}

function tilePlacementsOverlap(first, second) {
  return first.column < second.column + second.columnSpan &&
    first.column + first.columnSpan > second.column &&
    first.row < second.row + second.rowSpan &&
    first.row + first.rowSpan > second.row;
}

function createSnapTray(count) {
  const tray = document.createElement("div");
  tray.className = "snap-tray";
  const side = Math.ceil(Math.sqrt(count));
  const layouts = snapLayouts.filter(([, rows]) => rows <= 2 || rows === side);
  tray.innerHTML = layouts.map(([columns, rows]) =>
    `<div class="snap-layout" style="grid-template-columns:repeat(${columns},1fr);grid-template-rows:repeat(${rows},1fr)">
      ${Array.from({ length: columns * rows }, (_, i) =>
        `<div class="snap-zone" data-columns="${columns}" data-rows="${rows}" data-zone="${i}"></div>`).join("")}
    </div>`).join("");
  document.getElementById("app").append(tray);
  return tray;
}

function snapTarget(tray, event) {
  let target;
  for (const zone of tray.querySelectorAll(".snap-zone")) {
    const rect = zone.getBoundingClientRect();
    const active = event.clientX >= rect.left && event.clientX < rect.right &&
      event.clientY >= rect.top && event.clientY < rect.bottom;
    zone.classList.toggle("is-active", active);
    if (active) target = zone.dataset;
  }
  return target;
}

function beginTilePointer(event, tileElement, mode) {
  if (event.button !== 0 || state.positioning || state.savingPlacement) return;
  event.preventDefault();
  event.stopPropagation();
  const wall = getWallRenderValues();
  const freeform = isFreeformWall(wall);
  const { items, bounds } = layoutContext(wall);
  const index = items.findIndex(item => item.element === tileElement);
  if (index < 0) return;
  const { base, ratio } = items[index];
  const moving = mode === "move";
  const initial = freeform ? arrange(items, bounds) : items.map(item => tilePlacement(item.tile, wall));
  const start = initial[index];
  const obstacles = initial.filter((_, i) => i !== index);
  const app = document.getElementById("app");
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const handle = event.target.closest("button") || tileElement;
  handle.setPointerCapture(event.pointerId);
  let preview;
  let tray;
  let snapped = false;
  state.positioning = true;
  state.cancelInteraction = () => finish(true);

  function update(e) {
    if (e.pointerId !== event.pointerId) return;
    const dx = e.clientX - event.clientX;
    const dy = e.clientY - event.clientY;
    if (!preview) {
      if (Math.hypot(dx, dy) < (event.pointerType === "mouse" ? 3 : 8)) return;
      app.classList.add("is-positioning");
      // Pointer capture also sends a click after a drag or an Escape cancellation.
      const suppressClick = click => click.stopImmediatePropagation();
      tileElement.addEventListener("click", suppressClick, { once: true, capture: true });
      document.addEventListener("pointerdown", () => {
        tileElement.removeEventListener("click", suppressClick, true);
      }, { once: true, capture: true });
      if (freeform && moving) tray = createSnapTray(items.length);
    }
    preview = initial.slice();
    if (freeform) {
      const zone = tray && snapTarget(tray, e);
      snapped = Boolean(zone);
      tileElement.classList.toggle("snapped", snapped);
      if (zone) {
        preview = snap(items, bounds, index, +zone.columns, +zone.rows, +zone.zone);
      } else if (moving) {
        const proposed = { ...start, x: start.x + dx, y: start.y + dy };
        // Swap deliberately when centered over a neighbor, not on first contact.
        const other = initial.findIndex((r, i) => i !== index &&
          Math.abs(proposed.x + proposed.width / 2 - r.x - r.width / 2) < r.width / 4 &&
          Math.abs(proposed.y + proposed.height / 2 - r.y - r.height / 2) < r.height / 4);
        if (other >= 0) {
          preview[index] = fit(initial[other], ratio, true);
          preview[other] = fit(start, items[other].ratio, true);
        } else {
          preview[index] = nearest(proposed, bounds, obstacles) || start;
        }
      } else {
        let width = start.width + dx;
        let height = start.height + dy;
        if (ratio) {
          if (Math.abs(dx) >= Math.abs(dy)) height = width / ratio;
          else width = height * ratio;
        }
        preview[index] = resize(start, width, height, ratio, bounds, obstacles);
      }
      items.forEach(({ element }, i) => drawRect(element, preview[i]));
      return;
    }

    const { gridColumns: cols, gridRows: rows, tileGap: gap } = wall;
    const col = Math.round(dx * cols / (bounds.width + gap));
    const row = Math.round(dy * rows / (bounds.height + gap));
    const proposed = moving ? { ...start,
      column: clamp(start.column + col, 0, cols - start.columnSpan),
      row: clamp(start.row + row, 0, rows - start.rowSpan)
    } : { ...start,
      columnSpan: clamp(start.columnSpan + col, 1, cols - start.column),
      rowSpan: clamp(start.rowSpan + row, 1, rows - start.row)
    };
    const other = initial.findIndex((r, i) => i !== index && tilePlacementsOverlap(proposed, r));
    if (other < 0) preview[index] = proposed;
    else if (moving) {
      preview[index] = initial[other];
      preview[other] = start;
    }
    preview.forEach((p, i) => drawRect(items[i].element, fit(gridBox(bounds, cols, rows,
      p.column, p.row, p.columnSpan, p.rowSpan, gap), items[i].ratio, true)));
  }

  async function finish(cancelled) {
    controller.abort();
    state.positioning = false;
    state.cancelInteraction = null;
    app.classList.remove("is-positioning");
    tileElement.classList.remove("snapped");
    tray?.remove();
    if (!preview || cancelled) {
      if (cancelled) layoutTiles();
      return;
    }
    const values = preview.map((r, i) => freeform ? toGeometry(r, items[i].tile.sizeUnit, bounds) : r);
    // A crowded wall may have been repaired on display. Commit repaired neighbors
    // together with the drag, so an old overlapping rectangle can't undo the move.
    const changed = items.map(({ tile, ratio }, i) => {
      if (i === index || snapped || preview[i] !== initial[i]) return true;
      if (!freeform) return Object.keys(initial[i]).some(key => items[i].base[key] !== initial[i][key]);
      if (state.tileDrafts.get(tile.id)?.sizeUnit) return false;
      const requested = fit(fromGeometry(tile, bounds), ratio);
      return Object.keys(requested).some(key => Math.abs(requested[key] - initial[i][key]) > 0.01);
    });
    const additional = values.flatMap((value, i) => i !== index && changed[i]
      ? [{ tileId: items[i].tile.id, ...value }] : []);
    const path = freeform ? "geometry" : "placement";
    const body = { ...values[index], [freeform ? "additionalGeometries" : "additionalPlacements"]: additional };
    state.savingPlacement = true;
    try {
      await api(`/api/walls/${encodeURIComponent(state.wallId)}/tiles/${encodeURIComponent(base.id)}/${path}`, {
        method: "PUT", body: JSON.stringify(body)
      });
      values.forEach((value, i) => {
        if (!changed[i]) return;
        const target = items[i].base;
        if (freeform) setTileGeometry(target, value);
        else setTilePlacement(target, value);
        if (target.id === state.selectedTileId) syncPlacementFields(target);
      });
    } catch (error) {
      console.error(error);
      showToast(t("messages.saveFailed"));
    } finally {
      state.savingPlacement = false;
      layoutTiles();
    }
  }
  document.addEventListener("pointermove", update, options);
  document.addEventListener("pointerup", e => {
    if (e.pointerId === event.pointerId) finish(false);
  }, options);
  handle.addEventListener("lostpointercapture", () => finish(true), options);
  window.addEventListener("blur", () => finish(true), options);
  window.addEventListener("resize", () => finish(true), options);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") finish(true);
  }, options);
}

function syncPlacementFields(tile) {
  const view = getTileRenderValues(tile, getWallRenderValues());
  const values = {
    "tile-size-unit": view.sizeUnit,
    "tile-x": formatNumber(view.x),
    "tile-y": formatNumber(view.y),
    "tile-width": formatNumber(view.width),
    "tile-height": formatNumber(view.height)
  };
  Object.entries(values).forEach(([id, value]) => {
    const input = document.getElementById(id);
    if (input) input.value = value;
  });
  const form = document.getElementById("tile-form");
  if (form) rememberGeometry(form);
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

function isFreeformWall(wall = state.wall) {
  return String(wall?.layoutPreset || "").toLowerCase() === "freeform";
}

function geometryNumber(value, fallback) {
  if (value === "" || value == null) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function formatNumber(value, fallback = 0) {
  const number = geometryNumber(value, fallback);
  return String(Math.round(number * 100) / 100);
}

function defaultTileGeometry(tile, wall = state.wall) {
  const columns = Math.max(1, Number(wall?.gridColumns) || 1);
  const rows = Math.max(1, Number(wall?.gridRows) || 1);
  const column = clamp(Number(tile.column) || 0, 0, columns - 1);
  const row = clamp(Number(tile.row) || 0, 0, rows - 1);
  const columnSpan = clamp(Number(tile.columnSpan) || 1, 1, columns - column);
  const rowSpan = clamp(Number(tile.rowSpan) || 1, 1, rows - row);
  return {
    x: 100 * column / columns,
    y: 100 * row / rows,
    width: 100 * columnSpan / columns,
    height: 100 * rowSpan / rows
  };
}

function normalizeClientGeometry(tile) {
  const pixels = tile.sizeUnit === "pixels";
  const coordinateMaximum = pixels ? 10000 : 99;
  const sizeMaximum = pixels ? 10000 : 100;
  tile.x = clamp(geometryNumber(tile.x, 0), 0, coordinateMaximum);
  tile.y = clamp(geometryNumber(tile.y, 0), 0, coordinateMaximum);
  tile.width = clamp(geometryNumber(tile.width, 1), 1, sizeMaximum);
  tile.height = clamp(geometryNumber(tile.height, 1), 1, sizeMaximum);
  if (!pixels) {
    tile.width = clamp(tile.width, 1, Math.max(1, 100 - tile.x));
    tile.height = clamp(tile.height, 1, Math.max(1, 100 - tile.y));
  }
  return tile;
}

function renderInspector() {
  closeColorPicker();
  const inspector = document.getElementById("inspector");
  const shouldShow = state.mode === "edit" && Boolean(state.inspectorTarget);
  inspector.hidden = !shouldShow;
  if (!shouldShow) {
    inspector.innerHTML = "";
    return;
  }

  if (state.session.editorProtectionEnabled && !state.session.editor)
    state.inspectorTarget = "access";

  const selected = document.querySelector('.stream-tile[aria-selected="true"]');
  const rect = selected?.getBoundingClientRect();
  inspector.classList.toggle("on-left", state.inspectorTarget === "tile" && rect &&
    rect.left + rect.width / 2 > window.innerWidth / 2);
  const scrollTop = state.inspectorTarget === "wall" && inspector.querySelector("#wall-settings-form")
    ? inspector.scrollTop : 0;
  if (state.inspectorTarget === "access")
    inspector.innerHTML = renderAccessInspector();
  else if (state.inspectorTarget === "wall")
    inspector.innerHTML = renderWallInspector();
  else
    inspector.innerHTML = renderTileInspector();

  applyLabels(inspector);
  wireInspector(inspector);
  updateGridHint(getWallRenderValues());
  inspector.scrollTop = scrollTop;
}

function updateGridHint(wall) {
  const hint = document.getElementById("grid-capacity");
  if (!hint) return;
  const visible = getVisibleTiles(wall).length;
  hint.hidden = visible === wall.tiles.length;
  if (!hint.hidden) hint.textContent = t("messages.gridCapacity", { visible, total: wall.tiles.length });
}

const aspectOptions = [["respectSource", "options.respectSource"], ["fourByThree", "options.fourByThree"], ["sixteenByNine", "options.sixteenByNine"], ["cover", "options.cover"], ["stretch", "options.stretch"]];
const titleOptions = [["none", "options.noTitle"], ["bar", "options.titleBar"], ["small", "options.smallTitle"]];

function renderWallInspector() {
  const values = { ...state.wall, ...(state.wallDraft || {}) };
  const layoutOnlyDisabled = isFreeformWall(values) ? " disabled" : "";
  const activeTheme = getActiveThemePreset(values);
  return `<form id="wall-settings-form">
    <div class="inspector-head">
      <div><h2 data-i18n="labels.wallSettings"></h2><p data-i18n="app.tagline"></p></div>
      <button class="icon-button" type="button" data-action="close" data-label-key="actions.close" data-tooltip-key="tooltips.close">
        <span data-icon="close" aria-hidden="true"></span>
      </button>
    </div>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.page"></p>
      <div class="wall-fields">
        <div class="field"><label for="wall-name-input" data-i18n="labels.wallName"></label><input id="wall-name-input" name="name" value="${escapeAttribute(values.name)}"></div>
        <div class="field"><label for="wall-language" data-i18n="labels.language"></label><select id="wall-language" name="locale"><option value="en">English</option></select></div>
        <div class="field check-row"><label for="wall-auto-hide" data-i18n="labels.autoHideToolbar"></label><input id="wall-auto-hide" name="autoHideToolbar" type="checkbox" ${values.autoHideToolbar ? "checked" : ""}></div>
      </div>
    </section>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.videoDefaults"></p>
      <div class="wall-fields">
        <div class="field"><label for="wall-title-display" data-i18n="labels.titleDisplay"></label><select id="wall-title-display" name="titleDisplay">${selectOptions(titleOptions, values.titleDisplay)}</select></div>
        ${values.tiles.some(tile => !tile.useWallTitle) ? `<div class="field override-reset"><input id="wall-reset-titles" name="resetTitleOverrides" type="checkbox" ${values.resetTitleOverrides ? "checked" : ""}><label for="wall-reset-titles" data-i18n="labels.resetTitleOverrides"></label></div>` : ""}
        <div class="field"><label for="wall-aspect" data-i18n="labels.aspect"></label><select id="wall-aspect" name="aspect">${selectOptions(aspectOptions, values.aspect)}</select></div>
        ${values.tiles.some(tile => !tile.useWallAspect) ? `<div class="field override-reset"><input id="wall-reset-aspects" name="resetAspectOverrides" type="checkbox" ${values.resetAspectOverrides ? "checked" : ""}><label for="wall-reset-aspects" data-i18n="labels.resetAspectOverrides"></label></div>` : ""}
      </div>
    </section>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.grid"></p>
      <div class="field-grid wall-grid">
        <div class="field"><label for="wall-grid-columns" data-i18n="labels.gridColumns"></label><input id="wall-grid-columns" name="gridColumns" type="number" min="1" max="12" value="${escapeAttribute(values.gridColumns)}"${layoutOnlyDisabled}></div>
        <div class="field"><label for="wall-grid-rows" data-i18n="labels.gridRows"></label><input id="wall-grid-rows" name="gridRows" type="number" min="1" max="12" value="${escapeAttribute(values.gridRows)}"${layoutOnlyDisabled}></div>
        <div class="field"><label for="wall-video-spacing" data-i18n="labels.videoSpacing"></label><input id="wall-video-spacing" name="tileGap" type="number" min="0" max="64" value="${escapeAttribute(values.tileGap ?? 5)}"${layoutOnlyDisabled}></div>
        <p class="field-hint full" id="grid-capacity" hidden></p>
      </div>
    </section>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.quickTheme"></p>
      <div class="theme-presets" role="group" data-i18n-aria-label="labels.quickTheme">
        ${themePresetOrder.map(key => {
          const preset = themePresets[key];
          const active = key === activeTheme ? " is-active" : "";
          return `<button class="theme-preset${active}" type="button" data-theme-preset="${key}" data-label-key="themes.${key}" aria-pressed="${key === activeTheme}">
            <span class="theme-swatch" aria-hidden="true" style="--theme-preview-bg:${preset.backgroundColor}; --theme-preview-panel:${preset.panelColor}; --theme-preview-accent:${preset.accentColor};"></span>
            <span class="theme-preset-label" data-i18n="themes.${key}"></span>
          </button>`;
        }).join("")}
      </div>
      <div class="field-grid wall-colors">
        <div class="field"><label for="wall-background" data-i18n="labels.background"></label>${colorControlMarkup("wall-background", "backgroundColor", values.backgroundColor, "labels.background", "#0d1114")}</div>
        <div class="field"><label for="wall-foreground" data-i18n="labels.foreground"></label>${colorControlMarkup("wall-foreground", "foregroundColor", values.foregroundColor, "labels.foreground", "#edf3f4")}</div>
        <div class="field"><label for="wall-panel" data-i18n="labels.panel"></label>${colorControlMarkup("wall-panel", "panelColor", values.panelColor, "labels.panel", "#151a1f")}</div>
        <div class="field"><label for="wall-accent" data-i18n="labels.accent"></label>${colorControlMarkup("wall-accent", "accentColor", values.accentColor, "labels.accent", "#e7a346")}</div>
      </div>
    </section>
    <section class="inspector-section access-summary">
      <p class="section-label" data-i18n="labels.editorAccess"></p>
      <p class="access-status" data-i18n="${state.session.editorProtectionEnabled ? "messages.editorPinEnabled" : "messages.editorOpen"}"></p>
      <button class="icon-button" type="button" data-action="access" data-label-key="actions.manageAccess" data-tooltip-key="tooltips.manageAccess">
        <span data-icon="${state.session.editorProtectionEnabled ? "lock" : "unlock"}" aria-hidden="true"></span>
      </button>
    </section>
    <section class="inspector-section access-summary">
      <p class="section-label" data-i18n="labels.backup"></p>
      <p class="access-status" data-i18n="messages.backupHint"></p>
      <button class="icon-button" type="button" data-action="backup" data-label-key="actions.backup" data-tooltip-key="tooltips.backup">
        <span data-icon="download" aria-hidden="true"></span>
      </button>
    </section>
    <div class="form-actions">
      <button class="icon-button" type="button" data-action="close" data-label-key="actions.close" data-tooltip-key="tooltips.close"><span data-icon="close" aria-hidden="true"></span></button>
      <button class="icon-button primary" type="submit" data-label-key="actions.save" data-tooltip-key="tooltips.save"><span data-icon="check" aria-hidden="true"></span></button>
    </div>
  </form>`;
}

function renderAccessInspector() {
  const unlocked = state.session.editor;
  const protectedWall = state.session.editorProtectionEnabled;
  const heading = unlocked ? t("labels.editorAccess") : t("messages.editorUnlock");
  const description = unlocked
    ? (protectedWall ? t("messages.editorPinChange") : t("messages.editorOpenDescription"))
    : t("messages.editorPinRequired");
  const placeholder = unlocked && protectedWall ? t("messages.pinClearHint") : "";
  return `<form id="access-form">
    <div class="inspector-head">
      <div><h2>${escapeHtml(heading)}</h2><p>${escapeHtml(description)}</p></div>
      <button class="icon-button" type="button" data-action="close" data-label-key="actions.close" data-tooltip-key="tooltips.close">
        <span data-icon="close" aria-hidden="true"></span>
      </button>
    </div>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.editorAccess"></p>
      <div class="field-grid">
        <div class="field full"><label for="editor-pin" data-i18n="${unlocked && protectedWall ? "labels.newEditorPin" : "labels.editorPin"}"></label><input id="editor-pin" name="pin" type="password" autocomplete="${unlocked ? "new-password" : "current-password"}" placeholder="${escapeAttribute(placeholder)}"></div>
      </div>
    </section>
    <div class="form-actions">
      <button class="icon-button" type="button" data-action="close" data-label-key="actions.close" data-tooltip-key="tooltips.close"><span data-icon="close" aria-hidden="true"></span></button>
      <button class="icon-button primary" type="submit" data-label-key="actions.${unlocked ? "save" : "unlock"}" data-tooltip-key="tooltips.${unlocked ? "save" : "unlock"}"><span data-icon="${unlocked ? "check" : "unlock"}" aria-hidden="true"></span></button>
    </div>
  </form>`;
}

function renderTileInspector() {
  const tile = state.wall.tiles.find(item => item.id === state.selectedTileId) || state.wall.tiles[0];
  if (!tile)
    return `<div class="inspector-head"><div><h2>${escapeHtml(t("status.waiting"))}</h2></div></div>`;

  state.selectedTileId = tile.id;
  const draft = state.tileDrafts.get(tile.id) || {};
  const value = name => Object.prototype.hasOwnProperty.call(draft, name) ? draft[name] : tile[name];
  const wall = getWallRenderValues();
  const freeform = isFreeformWall(wall);
  const tileView = getTileRenderValues(tile, wall);
  if (freeform && !draft.sizeUnit) {
    const { items, bounds } = layoutContext(wall);
    const index = items.findIndex(item => item.tile.id === tile.id);
    if (index >= 0)
      Object.assign(tileView, toGeometry(arrange(items, bounds)[index], tileView.sizeUnit, bounds));
  }
  const geometryDisabled = freeform ? "" : " disabled";
  const geometryHint = freeform ? "messages.freeformGeometryHint" : "messages.layoutGeometryHint";
  const geometryUnit = tileView.sizeUnit === "pixels" ? "pixels" : "percent";
  const geometryMaximum = geometryUnit === "pixels" ? "10000" : "100";
  const title = String(value("title") ?? "");
  const tileIndex = state.wall.tiles.indexOf(tile) + 1;
  const testResult = state.testResults.get(tile.id);
  const testClass = testResult?.running ? "is-running" : testResult ? (testResult.success ? "is-success" : "is-error") : "";
  return `<form id="tile-form">
    <div class="inspector-head">
      <div><h2 title="${escapeAttribute(title)}">${escapeHtml(title || t("labels.video"))}</h2><p>${escapeHtml(t("labels.stream"))} ${tileIndex} | <span id="inspector-status">${escapeHtml(statusLabel(tile, state.players.get(tile.id)?.reportedState || state.statusByTile.get(tile.id)?.state))}</span></p></div>
      <button class="icon-button" type="button" data-action="delete" data-label-key="actions.delete" data-tooltip-key="tooltips.delete"><span data-icon="trash" aria-hidden="true"></span></button>
    </div>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.source"></p>
      <div class="field-grid">
        <div class="field full check-row"><label for="tile-enabled" data-i18n="labels.enableSource"></label><input id="tile-enabled" name="enabled" type="checkbox" ${(draft.enabled ?? (tile.enabled || !tile.host)) ? "checked" : ""}></div>
        <div class="field"><label for="tile-protocol" data-i18n="labels.protocol"></label><select id="tile-protocol" name="protocol">${selectOptions([["rtsp", "options.rtsp"], ["rtp", "options.rtp"], ["udp", "options.udp"]], value("protocol"))}</select></div>
        <div class="field"><label for="tile-port" data-i18n="labels.port"></label><input id="tile-port" name="port" type="number" min="1" max="65535" value="${escapeAttribute(value("port"))}"></div>
        <div class="field full"><label for="tile-host" data-i18n="labels.host"></label><input id="tile-host" name="host" value="${escapeAttribute(value("host"))}"></div>
        <div class="field full"><label for="tile-path" data-i18n="labels.path"></label><input id="tile-path" name="path" value="${escapeAttribute(value("path"))}"></div>
        <div class="field"><label for="tile-username" data-i18n="labels.username"></label><input id="tile-username" name="username" value="${escapeAttribute(value("username"))}"></div>
        <div class="field"><label for="tile-password" data-i18n="labels.password"></label><input id="tile-password" name="password" type="password" value="${escapeAttribute(value("password") || "")}" placeholder="${escapeAttribute(tile.hasPassword ? t("messages.passwordKeep") : "")}"></div>
        <div class="field"><label for="tile-transport" data-i18n="labels.transport"></label><select id="tile-transport" name="transport">${selectOptions([["auto", "options.auto"], ["tcp", "options.tcp"], ["udp", "options.udp"], ["multicast", "options.multicast"], ["rtp", "options.rtp"], ["mpegTs", "options.mpegTs"]], value("transport"))}</select></div>
        <div class="field"><label for="tile-codec" data-i18n="labels.codec"></label><select id="tile-codec" name="codec">${selectOptions([["auto", "options.auto"], ["h264", "options.h264"], ["h265", "options.h265"], ["mjpeg", "options.mjpeg"]], value("codec"))}</select></div>
      </div>
      <div class="source-actions">
        <button id="tile-test" ${testResult?.running ? "disabled" : ""} class="icon-button" type="button" data-action="test" data-label-key="actions.testSource" data-tooltip-key="tooltips.testSource"><span data-icon="link" aria-hidden="true"></span></button>
        <span id="tile-test-result" class="test-result ${testClass}" role="status" aria-live="polite">${escapeHtml(testResult ? sourceTestMessage(testResult) : t("messages.testNotRun"))}</span>
      </div>
    </section>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.presentation"></p>
      <div class="field-grid">
        <div class="field full"><label for="tile-title" data-i18n="labels.title"></label><input id="tile-title" name="title" value="${escapeAttribute(value("title"))}"></div>
        <div class="field full"><label for="tile-size-unit" data-i18n="labels.sizeUnit"></label><select id="tile-size-unit" name="sizeUnit"${geometryDisabled}>${selectOptions([["pixels", "options.pixels"], ["percent", "options.percent"]], geometryUnit)}</select></div>
        <p class="field-hint full" data-i18n="${geometryHint}"></p>
        <div class="field"><label for="tile-x" data-i18n="labels.positionX"></label><input id="tile-x" name="x" type="number" min="0" max="${geometryUnit === "pixels" ? "10000" : "99"}" step="any" value="${escapeAttribute(formatNumber(tileView.x))}"${geometryDisabled}></div>
        <div class="field"><label for="tile-y" data-i18n="labels.positionY"></label><input id="tile-y" name="y" type="number" min="0" max="${geometryUnit === "pixels" ? "10000" : "99"}" step="any" value="${escapeAttribute(formatNumber(tileView.y))}"${geometryDisabled}></div>
        <div class="field"><label for="tile-width" data-i18n="labels.width"></label><input id="tile-width" name="width" type="number" min="1" max="${geometryMaximum}" step="any" value="${escapeAttribute(formatNumber(tileView.width))}"${geometryDisabled}></div>
        <div class="field"><label for="tile-height" data-i18n="labels.height"></label><input id="tile-height" name="height" type="number" min="1" max="${geometryMaximum}" step="any" value="${escapeAttribute(formatNumber(tileView.height))}"${geometryDisabled}></div>
        <div class="field full"><label for="tile-aspect" data-i18n="labels.aspect"></label><select id="tile-aspect" name="aspect">${selectOptions([["wall", "options.useWallSetting"], ...aspectOptions], value("useWallAspect") ? "wall" : value("aspect") === "contain" ? "respectSource" : value("aspect"))}</select></div>
        <div class="field full"><label for="tile-zoom" data-i18n="labels.zoom"></label><input id="tile-zoom" name="zoom" type="number" min="1" max="10" step="any" value="${escapeAttribute(value("zoom") ?? 1)}"></div>
        <div class="full field"><div class="region-tools">
          <button type="button" class="text-button" data-action="region" data-i18n="labels.selectRegion"></button>
          <button type="button" class="text-button" data-action="reset-zoom" data-i18n="labels.resetZoom"></button>
        </div></div>
      </div>
    </section>
    <section class="inspector-section">
      <p class="section-label" data-i18n="labels.frameTitle"></p>
      <div class="field-grid">
        <div class="field"><label for="tile-border-width" data-i18n="labels.borderSize"></label><input id="tile-border-width" name="borderWidth" type="number" min="0" max="24" value="${escapeAttribute(value("borderWidth"))}"></div>
        <div class="field"><label for="tile-border-color" data-i18n="labels.borderColor"></label>${colorControlMarkup("tile-border-color", "borderColor", value("borderColor"), "labels.borderColor", "#e7a346")}</div>
        <div class="field full"><label for="tile-title-display" data-i18n="labels.titleDisplay"></label><select id="tile-title-display" name="titleDisplay">${selectOptions([["wall", "options.useWallSetting"], ...titleOptions], value("useWallTitle") ? "wall" : !value("showTitle") ? "none" : value("titleBar") ? "bar" : "small")}</select></div>
        <div class="field full"><label for="tile-title-background" data-i18n="labels.titleBackground"></label><select id="tile-title-background" name="titleBackground">${selectOptions([["borderColor", "options.borderColor"], ["customColor", "options.customColor"], ["transparent", "options.transparent"]], value("titleBackground"))}</select></div>
        <div class="field full"><label for="tile-title-background-color" data-i18n="labels.titleBackgroundColor"></label>${colorControlMarkup("tile-title-background-color", "titleBackgroundColor", value("titleBackgroundColor") || value("borderColor"), "labels.titleBackgroundColor", value("borderColor") || "#e7a346")}</div>
      </div>
    </section>
    <div class="form-actions">
      <button class="icon-button" type="button" data-action="close" data-label-key="actions.close" data-tooltip-key="tooltips.close"><span data-icon="close" aria-hidden="true"></span></button>
      <button class="icon-button primary" type="submit" data-label-key="actions.save" data-tooltip-key="tooltips.save"><span data-icon="check" aria-hidden="true"></span></button>
    </div>
  </form>`;
}

const geometryFields = ["sizeUnit", "x", "y", "width", "height"];
const sourceFields = ["enabled", "protocol", "host", "port", "path", "username", "password", "transport", "codec"];
const initialGeometry = new WeakMap();

function rememberGeometry(form) {
  initialGeometry.set(form, Object.fromEntries(geometryFields.map(name => [name, readFormValue(form, name)])));
}

function captureEditorDraft(form) {
  if (form.id === "tile-form") {
    const tileId = state.selectedTileId;
    const tile = state.wall.tiles.find(item => item.id === tileId);
    if (!tile) return;

    syncColorControlValues(form);
    const previous = state.tileDrafts.get(tileId);
    const draft = {};
    if (previous && "region" in previous) draft.region = previous.region;
    const title = titleSettings(form);
    if (title.useWallTitle !== tile.useWallTitle ||
        (!title.useWallTitle && (title.showTitle !== tile.showTitle || title.titleBar !== tile.titleBar)))
      Object.assign(draft, title);
    const aspect = aspectSettings(form, getWallRenderValues());
    if (aspect.useWallAspect !== tile.useWallAspect || (!aspect.useWallAspect &&
        aspect.aspect !== (tile.aspect === "contain" ? "respectSource" : tile.aspect)))
      Object.assign(draft, aspect);
    for (const name of ["title", "zoom", "borderWidth", "borderColor", "titleBackground", "titleBackgroundColor"]) {
      const value = readFormValue(form, name);
      if (String(tile[name]) !== String(value)) draft[name] = value;
    }
    // Displayed coordinates can be rounded, fitted or moved to avoid a neighbor.
    // Merely opening the inspector must not commit those viewport adjustments.
    const initial = initialGeometry.get(form);
    if (!form.elements.sizeUnit.disabled && (previous?.sizeUnit ||
        geometryFields.some(name => readFormValue(form, name) !== initial[name]))) {
      for (const name of geometryFields) draft[name] = readFormValue(form, name);
    }
    const source = Object.fromEntries(sourceFields.map(name => [name, readFormValue(form, name)]));
    const saved = { ...tile, enabled: tile.enabled || !tile.host, password: "" };
    if (sourceFields.some(name => String(source[name]) !== String(saved[name]))) {
      Object.assign(draft, source);
      draft.sourceRevision = previous?.sourceRevision ?? tile.sourceRevision;
    }
    state.tileDrafts.set(tileId, draft);
    applyTileDraftPreview(tileId);
    return;
  }

  if (form.id === "wall-settings-form") {
    syncColorControlValues(form);
    const draft = {};
    ["name", "locale", "autoHideToolbar", "titleDisplay", "resetTitleOverrides", "aspect", "resetAspectOverrides", "gridColumns", "gridRows", "tileGap", "backgroundColor", "foregroundColor", "panelColor", "accentColor"]
      .forEach(name => {
        const field = form.elements.namedItem(name);
        if (!field) return;
        const value = readFormValue(form, name);
        if (String(value) !== String(state.wall[name] ?? false)) draft[name] = value;
      });
    state.wallDraft = Object.keys(draft).length ? draft : null;
    applyWallDraftPreview();
  }
}

function applyTileDraftPreview(tileId) {
  if (!state.wall || !tileId) return;
  const tile = state.wall.tiles.find(item => item.id === tileId);
  const tileElement = document.querySelector(`.stream-tile[data-tile-id="${escapeAttribute(tileId)}"]`);
  if (!tile || !tileElement) return;
  updateTileElement(tileElement, tile, getWallRenderValues());
  layoutTiles();
  updateTileSelection();
}

function applyWallDraftPreview() {
  if (!state.wall) return;
  const wall = getWallRenderValues();
  applyWallSurface(wall);
  updateWallHeader(wall);
  patchCanvas(wall);
  updateGridHint(wall);
}

function discardEditorDrafts() {
  state.tileDrafts.clear();
  state.testResults.clear();
  state.wallDraft = null;
}

function wireSubmitButton(form) {
  const button = form?.querySelector("button[type=submit]");
  if (!button || button.dataset.submitButtonWired === "true") return;
  button.dataset.submitButtonWired = "true";
  button.addEventListener("click", event => {
    if (button.disabled) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    form.requestSubmit(button);
  });
}

function wireInspector(inspector) {
  inspector.querySelectorAll("[data-action=close]").forEach(button => {
    button.addEventListener("click", () => setMode("wall"));
  });
  inspector.querySelector("[data-action=access]")?.addEventListener("click", () => {
    state.inspectorTarget = "access";
    render({ preserveCanvas: true });
  });
  inspector.querySelector("[data-action=delete]")?.addEventListener("click", deleteSelectedTile);
  inspector.querySelector("[data-action=test]")?.addEventListener("click", testSelectedTile);
  inspector.querySelector("[data-action=backup]")?.addEventListener("click", createAndDownloadBackup);
  inspector.querySelectorAll("[data-theme-preset]").forEach(button => {
    button.addEventListener("click", () => applyThemePreset(button.dataset.themePreset));
  });
  const tileForm = inspector.querySelector("#tile-form");
  if (tileForm) rememberGeometry(tileForm);
  tileForm?.querySelector("[data-action=region]").addEventListener("click", () => selectRegion(tileForm));
  tileForm?.querySelector("[data-action=reset-zoom]").addEventListener("click", () => setRegion(tileForm, null));
  tileForm?.addEventListener("input", event => adjustGeometry(tileForm, event.target));
  ["input", "change"].forEach(eventName => tileForm?.addEventListener(eventName, event => {
    if (sourceFields.includes(event.target.name)) {
      state.testResults.delete(state.selectedTileId);
      updateTestResult();
    }
    if (event.type === "change") {
      if (event.target.name === "sizeUnit") adjustGeometry(tileForm, event.target);
      if (["x", "y", "width", "height", "aspect"].includes(event.target.name))
        constrainGeometry(tileForm);
    }
    captureEditorDraft(event.currentTarget);
  }));
  tileForm?.elements.namedItem("sizeUnit")?.addEventListener("change", event => {
    updateGeometryInputConstraints(tileForm, event.currentTarget.value);
  });
  tileForm?.addEventListener("submit", async event => {
    event.preventDefault();
    captureEditorDraft(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      await saveTile(event.currentTarget);
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  });
  wireSubmitButton(tileForm);
  const wallForm = inspector.querySelector("#wall-settings-form");
  ["input", "change"].forEach(eventName => wallForm?.addEventListener(eventName, event => {
    captureEditorDraft(event.currentTarget);
  }));
  wallForm?.addEventListener("submit", async event => {
    event.preventDefault();
    captureEditorDraft(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      await saveWallSettings(event.currentTarget);
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  });
  wireSubmitButton(wallForm);
  wireColorPickers(inspector);
  const accessForm = inspector.querySelector("#access-form");
  accessForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      await saveAccessSettings(new FormData(event.currentTarget));
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  });
  wireSubmitButton(accessForm);
  inspector.querySelector("#wall-language")?.addEventListener("change", async event => {
    const locale = event.currentTarget.value;
    localStorage.setItem("stream-wall-locale", locale);
    captureEditorDraft(event.currentTarget.form);
    await loadLocale(locale);
    render({ preserveCanvas: true });
  });
}

function adjustGeometry(form, input) {
  const wall = getWallRenderValues();
  if (!isFreeformWall(wall) || !["sizeUnit", "aspect", "width", "height"].includes(input.name)) return;
  const { items, bounds } = layoutContext(wall);
  const index = items.findIndex(item => item.tile.id === state.selectedTileId);
  if (index < 0) return;
  const { tile, element } = items[index];
  const unit = form.elements.sizeUnit.value;
  const ratio = aspectRatio(aspectSettings(form, wall), Number(element.dataset.sourceRatio));
  const rect = arrange(items, bounds)[index];
  let result;
  if (input.name === "sizeUnit") {
    if (unit === tile.sizeUnit) return;
    result = rect;
  } else if (input.name === "aspect") {
    result = fit(rect, ratio);
  } else {
    if (!ratio || !input.valueAsNumber) return;
    const horizontal = input.name === "width";
    const pixels = input.valueAsNumber * (unit === "pixels" ? 1 : bounds[input.name] / 100);
    result = { ...rect, width: horizontal ? pixels : pixels * ratio, height: horizontal ? pixels / ratio : pixels };
  }
  const geometry = toGeometry(result, unit, bounds);
  for (const name of ["x", "y", "width", "height"]) {
    if (input.name === name || (input.name !== "sizeUnit" && (name === "x" || name === "y"))) continue;
    form.elements[name].value = formatNumber(geometry[name]);
  }
}

function constrainGeometry(form) {
  const wall = getWallRenderValues();
  if (!isFreeformWall(wall)) return;
  const { items, bounds } = layoutContext(wall);
  const index = items.findIndex(item => item.tile.id === state.selectedTileId);
  if (index < 0) return;
  const { tile, base, ratio } = items[index];
  // Keep the other cameras in place while editing coordinates numerically.
  const original = items.slice();
  original[index] = { tile: base, ratio: aspectRatio(base, Number(items[index].element.dataset.sourceRatio)) };
  const occupied = arrange(original, bounds);
  const [start] = occupied.splice(index, 1);
  const wanted = fit(fromGeometry(tile, bounds), ratio);
  const safe = nearest(wanted, bounds, occupied) ||
    resize(start, wanted.width, wanted.height, ratio, bounds, occupied);
  const geometry = toGeometry(safe, tile.sizeUnit, bounds);
  for (const key of ["x", "y", "width", "height"])
    form.elements[key].value = formatNumber(geometry[key]);
}

function setRegion(form, region) {
  form.elements.zoom.value = "1";
  captureEditorDraft(form);
  state.tileDrafts.get(state.selectedTileId).region = region;
  applyTileDraftPreview(state.selectedTileId);
}

function selectRegion(form) {
  const tile = document.querySelector('.stream-tile[aria-selected="true"]');
  if (!tile?.querySelector(".has-video")) {
    showToast(t("status.noVideo"));
    return;
  }
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const app = document.getElementById("app");
  const layer = document.createElement("div");
  layer.className = "region-layer";
  const box = document.createElement("div");
  box.className = "region-box";
  box.hidden = true;
  layer.append(box);
  tile.append(layer);
  const hint = document.createElement("div");
  hint.className = "region-hint";
  hint.innerHTML = `<span>${escapeHtml(t("labels.drawRegion"))}</span>
    <button type="button" class="text-button">${escapeHtml(t("labels.cancelRegion"))}</button>`;
  app.append(hint);
  app.classList.add("is-positioning");
  tile.classList.add("selecting-region");
  state.positioning = true;
  state.cancelInteraction = () => finish();
  const bounds = layer.getBoundingClientRect();
  if (bounds.right + hint.offsetWidth + 16 <= window.innerWidth) {
    hint.style.left = "auto";
    hint.style.right = "8px";
    hint.style.transform = "none";
  } else if (bounds.left >= hint.offsetWidth + 16) {
    hint.style.left = "8px";
    hint.style.transform = "none";
  } else if (bounds.top < 80) {
    hint.style.top = "auto";
    hint.style.bottom = "8px";
  }
  let start;
  function finish(region) {
    controller.abort();
    layer.remove();
    hint.remove();
    app.classList.remove("is-positioning");
    tile.classList.remove("selecting-region");
    state.positioning = false;
    state.cancelInteraction = null;
    if (region) setRegion(form, region);
    layoutTiles();
  }
  const point = e => ({ x: clamp(e.clientX - bounds.left, 0, bounds.width),
    y: clamp(e.clientY - bounds.top, 0, bounds.height) });
  function selection(e) {
    const end = point(e);
    return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) };
  }
  layer.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    layer.setPointerCapture(e.pointerId);
    start = point(e);
  });
  layer.addEventListener("pointermove", e => {
    if (!start || !layer.hasPointerCapture(e.pointerId)) return;
    box.hidden = false;
    drawRect(box, selection(e));
  });
  layer.addEventListener("pointerup", e => {
    if (!start || !layer.hasPointerCapture(e.pointerId)) return;
    const rect = selection(e);
    if (rect.width < 3 || rect.height < 3) {
      start = null;
      box.hidden = true;
      return;
    }
    finish({ x: rect.x / bounds.width, y: rect.y / bounds.height,
      width: rect.width / bounds.width, height: rect.height / bounds.height });
  });
  layer.addEventListener("pointercancel", () => finish());
  hint.querySelector("button").addEventListener("click", () => finish());
  window.addEventListener("resize", () => finish(), options);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") finish();
  }, options);
  document.addEventListener("pointerdown", e => {
    if (!layer.contains(e.target) && !hint.contains(e.target)) finish();
  }, { ...options, capture: true });
}

function updateGeometryInputConstraints(form, unit) {
  const pixels = unit === "pixels";
  const coordinateMaximum = pixels ? "10000" : "99";
  const sizeMaximum = pixels ? "10000" : "100";
  const step = "any";
  ["x", "y"].forEach(name => {
    const input = form?.elements?.namedItem(name);
    if (!input) return;
    input.min = "0";
    input.max = coordinateMaximum;
    input.step = step;
  });
  ["width", "height"].forEach(name => {
    const input = form?.elements?.namedItem(name);
    if (!input) return;
    input.min = "1";
    input.max = sizeMaximum;
    input.step = step;
  });
}

function colorControlMarkup(id, name, value, labelKey, fallback) {
  const color = normalizeColorHex(value, fallback);
  return `<div class="color-control" data-color-control data-color-fallback="${escapeAttribute(fallback)}">
    <button id="${escapeAttribute(id)}" class="color-trigger" type="button" data-color-trigger data-label-key="${escapeAttribute(labelKey)}" aria-haspopup="dialog" aria-controls="color-picker" aria-expanded="false">
      <span class="color-trigger-swatch" aria-hidden="true" style="--color-value:${color}"></span>
      <span class="color-trigger-value">${escapeHtml(color)}</span>
    </button>
    <input id="${escapeAttribute(id)}-value" name="${escapeAttribute(name)}" type="hidden" data-color-input value="${escapeAttribute(color)}">
  </div>`;
}

function wireColorPickers(root) {
  syncColorControlValues(root);
  root.querySelectorAll("[data-color-control]").forEach(control => {
    const trigger = control.querySelector("[data-color-trigger]");
    if (!trigger || trigger.dataset.colorPickerWired === "true") return;
    trigger.dataset.colorPickerWired = "true";
    trigger.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (activeColorPicker?.control === control) {
        closeColorPicker();
      } else {
        openColorPicker(control);
      }
    });
  });
}

function syncColorControlValues(root) {
  root?.querySelectorAll("[data-color-control]").forEach(control => {
    const source = control.querySelector("[data-color-input]");
    if (!source) return;
    const color = normalizeColorHex(source.value, control.dataset.colorFallback || "#000000");
    source.value = color;
    control.querySelector(".color-trigger-swatch")?.style.setProperty("--color-value", color);
    const value = control.querySelector(".color-trigger-value");
    if (value) value.textContent = color;
  });
}

function ensureColorPicker() {
  if (colorPickerElement) return colorPickerElement;

  const picker = document.createElement("div");
  picker.id = "color-picker";
  picker.className = "color-picker-popover";
  picker.setAttribute("role", "dialog");
  picker.setAttribute("aria-labelledby", "color-picker-title");
  picker.hidden = true;
  picker.innerHTML = `
    <div class="color-picker-head">
      <strong id="color-picker-title" data-i18n="labels.colorPicker"></strong>
      <button class="icon-button" type="button" data-color-close data-label-key="actions.close" data-tooltip-key="tooltips.close">
        <span data-icon="close" aria-hidden="true"></span>
      </button>
    </div>
    <div class="color-picker-saturation" data-color-saturation role="slider" tabindex="0" data-i18n-aria-label="labels.saturation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100">
      <span class="color-picker-saturation-thumb" data-color-saturation-thumb aria-hidden="true"></span>
    </div>
    <label class="color-picker-hue">
      <span data-i18n="labels.hue"></span>
      <input type="range" data-color-hue min="0" max="360" step="1" value="30" data-i18n-aria-label="labels.hue">
    </label>
    <div class="color-picker-footer">
      <span class="color-picker-preview" data-color-preview aria-hidden="true"></span>
      <label class="color-picker-hex">
        <span data-i18n="labels.hexColor"></span>
        <input type="text" data-color-hex maxlength="7" inputmode="text" autocapitalize="off" autocomplete="off" spellcheck="false">
      </label>
    </div>`;
  document.body.appendChild(picker);
  colorPickerElement = picker;

  applyLabels(picker);
  picker.querySelector("[data-color-close]").addEventListener("click", closeColorPicker);

  const saturation = picker.querySelector("[data-color-saturation]");
  const updateFromPointer = event => {
    if (!activeColorPicker || !saturation.hasPointerCapture?.(event.pointerId)) return;
    const bounds = saturation.getBoundingClientRect();
    activeColorPicker.saturation = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    activeColorPicker.value = clamp(1 - (event.clientY - bounds.top) / bounds.height, 0, 1);
    syncColorPicker(true);
  };
  saturation.addEventListener("pointerdown", event => {
    if (!activeColorPicker || (event.button !== undefined && event.button !== 0)) return;
    event.preventDefault();
    saturation.setPointerCapture?.(event.pointerId);
    const bounds = saturation.getBoundingClientRect();
    activeColorPicker.saturation = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    activeColorPicker.value = clamp(1 - (event.clientY - bounds.top) / bounds.height, 0, 1);
    syncColorPicker(true);
  });
  saturation.addEventListener("pointermove", updateFromPointer);
  saturation.addEventListener("pointerup", event => saturation.releasePointerCapture?.(event.pointerId));
  saturation.addEventListener("pointercancel", event => saturation.releasePointerCapture?.(event.pointerId));
  saturation.addEventListener("keydown", event => {
    if (!activeColorPicker) return;
    const step = event.shiftKey ? 0.1 : 0.02;
    let handled = true;
    if (event.key === "ArrowLeft") activeColorPicker.saturation -= step;
    else if (event.key === "ArrowRight") activeColorPicker.saturation += step;
    else if (event.key === "ArrowUp") activeColorPicker.value += step;
    else if (event.key === "ArrowDown") activeColorPicker.value -= step;
    else handled = false;
    if (handled) {
      event.preventDefault();
      activeColorPicker.saturation = clamp(activeColorPicker.saturation, 0, 1);
      activeColorPicker.value = clamp(activeColorPicker.value, 0, 1);
      syncColorPicker(true);
    }
  });

  picker.querySelector("[data-color-hue]").addEventListener("input", event => {
    if (!activeColorPicker) return;
    activeColorPicker.hue = Number(event.currentTarget.value) || 0;
    syncColorPicker(true);
  });
  picker.querySelector("[data-color-hex]").addEventListener("input", event => {
    if (!activeColorPicker) return;
    const parsed = parseHexColor(event.currentTarget.value);
    event.currentTarget.classList.toggle("is-invalid", !parsed);
    if (!parsed) return;
    const hsv = rgbToHsv(parsed);
    activeColorPicker.hue = hsv.h;
    activeColorPicker.saturation = hsv.s;
    activeColorPicker.value = hsv.v;
    syncColorPicker(true);
  });
  picker.querySelector("[data-color-hex]").addEventListener("blur", () => {
    if (!activeColorPicker) return;
    syncColorPicker(false);
  });

  document.addEventListener("pointerdown", event => {
    if (!activeColorPicker || picker.hidden) return;
    if (picker.contains(event.target) || activeColorPicker.trigger.contains(event.target)) return;
    closeColorPicker();
  }, true);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && activeColorPicker) {
      event.preventDefault();
      closeColorPicker();
    }
  });
  window.addEventListener("resize", positionColorPicker);
  window.addEventListener("scroll", positionColorPicker, true);
  return picker;
}

function openColorPicker(control) {
  closeColorPicker();
  const source = control.querySelector("[data-color-input]");
  const trigger = control.querySelector("[data-color-trigger]");
  if (!source || !trigger) return;

  const hsv = rgbToHsv(parseHexColor(source.value) || { r: 0, g: 0, b: 0 });
  const picker = ensureColorPicker();
  activeColorPicker = {
    control,
    source,
    trigger,
    hue: hsv.h,
    saturation: hsv.s,
    value: hsv.v
  };
  applyLabels(picker);
  picker.hidden = false;
  picker.style.visibility = "hidden";
  trigger.setAttribute("aria-expanded", "true");
  syncColorPicker(false);
  positionColorPicker();
  picker.style.visibility = "";
}

function closeColorPicker() {
  if (!activeColorPicker) return;
  activeColorPicker.trigger?.setAttribute("aria-expanded", "false");
  if (colorPickerElement) {
    colorPickerElement.hidden = true;
    colorPickerElement.style.visibility = "";
  }
  activeColorPicker = null;
}

function positionColorPicker() {
  if (!activeColorPicker || !colorPickerElement || colorPickerElement.hidden) return;
  const triggerBounds = activeColorPicker.trigger.getBoundingClientRect();
  const pickerBounds = colorPickerElement.getBoundingClientRect();
  const margin = 8;
  const gap = 6;
  let left = triggerBounds.left;
  let top = triggerBounds.bottom + gap;
  if (left + pickerBounds.width > window.innerWidth - margin)
    left = window.innerWidth - pickerBounds.width - margin;
  left = Math.max(margin, left);
  if (top + pickerBounds.height > window.innerHeight - margin && triggerBounds.top - pickerBounds.height - gap >= margin)
    top = triggerBounds.top - pickerBounds.height - gap;
  top = Math.max(margin, Math.min(top, window.innerHeight - pickerBounds.height - margin));
  colorPickerElement.style.left = `${Math.round(left)}px`;
  colorPickerElement.style.top = `${Math.round(top)}px`;
}

function syncColorPicker(dispatchInput) {
  if (!activeColorPicker || !colorPickerElement) return;
  const color = hsvToHex(activeColorPicker.hue, activeColorPicker.saturation, activeColorPicker.value);
  const saturation = colorPickerElement.querySelector("[data-color-saturation]");
  const thumb = colorPickerElement.querySelector("[data-color-saturation-thumb]");
  const hue = colorPickerElement.querySelector("[data-color-hue]");
  const hex = colorPickerElement.querySelector("[data-color-hex]");
  const preview = colorPickerElement.querySelector("[data-color-preview]");
  const swatch = activeColorPicker.trigger.querySelector(".color-trigger-swatch");
  const value = activeColorPicker.trigger.querySelector(".color-trigger-value");

  activeColorPicker.source.value = color;
  swatch.style.setProperty("--color-value", color);
  value.textContent = color;
  saturation.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${activeColorPicker.hue}, 100%, 50%))`;
  saturation.setAttribute("aria-valuenow", String(Math.round(activeColorPicker.saturation * 100)));
  saturation.setAttribute("aria-valuetext", color);
  thumb.style.left = `${activeColorPicker.saturation * 100}%`;
  thumb.style.top = `${(1 - activeColorPicker.value) * 100}%`;
  hue.value = String(Math.round(activeColorPicker.hue));
  hex.value = color;
  hex.classList.remove("is-invalid");
  preview.style.setProperty("--color-value", color);
  if (dispatchInput)
    activeColorPicker.source.dispatchEvent(new Event("input", { bubbles: true }));
}

function normalizeColorHex(value, fallback) {
  const parsed = parseHexColor(value);
  return parsed ? rgbToHex(parsed) : fallback;
}

function parseHexColor(value) {
  let hex = String(value || "").trim().replace(/^#/, "");
  if (hex.length === 3) hex = hex.split("").map(character => character + character).join("");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16)
  };
}

function rgbToHsv({ r, g, b }) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  let hue = 0;
  if (delta > 0) {
    if (maximum === red) hue = 60 * (((green - blue) / delta) % 6);
    else if (maximum === green) hue = 60 * ((blue - red) / delta + 2);
    else hue = 60 * ((red - green) / delta + 4);
    if (hue < 0) hue += 360;
  }
  return {
    h: hue,
    s: maximum === 0 ? 0 : delta / maximum,
    v: maximum
  };
}

function hsvToHex(hue, saturation, value) {
  const h = ((hue % 360) + 360) % 360;
  const sector = h / 60;
  const index = Math.floor(sector);
  const fraction = sector - index;
  const p = value * (1 - saturation);
  const q = value * (1 - saturation * fraction);
  const t = value * (1 - saturation * (1 - fraction));
  const channels = [
    [value, t, p],
    [q, value, p],
    [p, value, t],
    [p, q, value],
    [t, p, value],
    [value, p, q]
  ][index % 6];
  return rgbToHex({
    r: Math.round(channels[0] * 255),
    g: Math.round(channels[1] * 255),
    b: Math.round(channels[2] * 255)
  });
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map(channel => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

function readFormValue(form, name, fallback = "") {
  const field = form?.elements?.namedItem?.(name);
  if (field)
    return field.type === "checkbox" ? field.checked : field.value;

  if (typeof form?.get === "function") {
    const value = form.get(name);
    return value == null ? fallback : value;
  }

  return fallback;
}

function readFormNumber(form, name, fallback) {
  const raw = readFormValue(form, name, fallback);
  if (raw === "" || raw == null) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function aspectSettings(form, wall) {
  const mode = form.elements.aspect.value;
  return { useWallAspect: mode === "wall", aspect: mode === "wall" ? wall.aspect : mode };
}

function titleSettings(form) {
  const mode = form.elements.namedItem("titleDisplay").value;
  return { useWallTitle: mode === "wall", showTitle: mode !== "none", titleBar: mode === "bar" };
}

async function saveTile(form) {
  const tile = state.wall.tiles.find(item => item.id === state.selectedTileId);
  if (!tile) return;

  const draft = state.tileDrafts.get(tile.id);
  const wall = getWallRenderValues();
  const changes = {};
  for (const name of ["title", "useWallTitle", "showTitle", "titleBar", "useWallAspect", "aspect",
    "borderColor", "titleBackground", "titleBackgroundColor"]) {
    if (name in draft) changes[name] = draft[name];
  }
  for (const name of ["zoom", "borderWidth"]) {
    if (name in draft) changes[name] = readFormNumber(form, name, tile[name]);
  }
  if ("region" in draft) {
    if (draft.region) changes.region = draft.region;
    else changes.resetRegion = true;
  }
  if (draft.sourceRevision) {
    changes.source = getTileSource(tile);
    changes.source.enabled &&= draft.enabled;
  }
  if (isFreeformWall(wall) && draft.sizeUnit) {
    const { items, bounds } = layoutContext(wall);
    const index = items.findIndex(item => item.tile.id === tile.id);
    if (index >= 0) changes.geometry = toGeometry(arrange(items, bounds)[index], draft.sizeUnit, bounds);
  }

  try {
    if (Object.keys(changes).length) {
      await api(`/api/walls/${encodeURIComponent(state.wallId)}/tiles/${encodeURIComponent(tile.id)}`, {
        method: "PATCH", body: JSON.stringify(changes)
      });
    }
    if (state.tileDrafts.get(tile.id) === draft) state.tileDrafts.delete(tile.id);
    await loadWall({ renderPage: false, refresh: false });
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.saved"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function applyThemePreset(presetKey) {
  const preset = themePresets[presetKey];
  const form = document.getElementById("wall-settings-form");
  if (!preset || !form) return;

  const buttons = [...form.querySelectorAll("[data-theme-preset]")];
  buttons.forEach(button => { button.disabled = true; });
  const colors = {};
  for (const name of ["backgroundColor", "foregroundColor", "panelColor", "accentColor"]) {
    const input = form.elements.namedItem(name);
    if (input) input.value = preset[name];
    colors[name] = preset[name];
  }
  captureEditorDraft(form);

  try {
    await savePresentation(colors);
    render({ preserveCanvas: true });
    showToast(t("messages.themeApplied"));
  } catch (error) {
    showToast(errorMessage(error, t("messages.saveFailed")));
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

function layoutRequest(wall) {
  const placements = isFreeformWall(wall) ? [] : getVisibleTiles(wall).map(tile => ({
    tileId: tile.id, column: tile.column, row: tile.row, columnSpan: tile.columnSpan, rowSpan: tile.rowSpan
  }));
  return { layoutPreset: wall.layoutPreset, gridColumns: wall.gridColumns, gridRows: wall.gridRows, placements };
}

async function savePresentation(changes) {
  state.wall = await api(`/api/walls/${encodeURIComponent(state.wallId)}/presentation`, {
    method: "PATCH", body: JSON.stringify(changes)
  });
}

async function saveWallSettings(form) {
  if (!state.wall) return;
  captureEditorDraft(form);
  const next = getWallRenderValues();
  const changes = {};
  for (const name of ["name", "locale", "autoHideToolbar", "titleDisplay", "aspect", "tileGap", "backgroundColor",
    "foregroundColor", "panelColor", "accentColor"]) {
    if (next[name] !== state.wall[name]) changes[name] = next[name];
  }
  if (next.resetAspectOverrides) changes.resetAspectOverrides = true;
  if (next.resetTitleOverrides) changes.resetTitleOverrides = true;
  if (!isFreeformWall(next) &&
      (next.gridColumns !== state.wall.gridColumns || next.gridRows !== state.wall.gridRows))
    changes.layout = layoutRequest(next);
  try {
    await savePresentation(changes);
    if (changes.resetAspectOverrides) {
      for (const draft of state.tileDrafts.values()) {
        delete draft.useWallAspect;
        delete draft.aspect;
      }
    }
    if (changes.resetTitleOverrides) {
      for (const draft of state.tileDrafts.values()) {
        delete draft.useWallTitle;
        delete draft.showTitle;
        delete draft.titleBar;
      }
    }
    state.wallDraft = null;
    if (state.wall.locale !== state.locale) await loadLocale(state.wall.locale || "en");
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.saved"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function createAndDownloadBackup(event) {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const backup = await api(`/api/walls/${encodeURIComponent(state.wallId)}/backups`, { method: "POST" });
    const response = await fetch(`/api/walls/${encodeURIComponent(state.wallId)}/backups/${encodeURIComponent(backup.fileName)}`);
    if (!response.ok) throw await createApiError(response);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = backup.fileName;
    link.click();
    URL.revokeObjectURL(url);
    showToast(t("messages.backupCreated"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.backupFailed")));
  } finally {
    button.disabled = false;
  }
}

async function saveAccessSettings(form) {
  const pin = String(form.get("pin") || "").trim();
  try {
    if (!state.session.editor) {
      const session = await api(`/api/walls/${encodeURIComponent(state.wallId)}/session/editor`, {
        method: "POST",
        body: JSON.stringify({ pin })
      });
      state.session = session;
      state.inspectorTarget = "wall";
      render({ preserveCanvas: true });
      showToast(t("messages.editorUnlocked"));
      return;
    }

    state.session = await api(`/api/walls/${encodeURIComponent(state.wallId)}/access`, {
      method: "PUT",
      body: JSON.stringify({ editorPin: pin })
    });
    state.inspectorTarget = "wall";
    render({ preserveCanvas: true });
    showToast(t("messages.accessSaved"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function lockEditor() {
  try {
    await api(`/api/walls/${encodeURIComponent(state.wallId)}/session/editor`, { method: "DELETE" });
    await loadSession();
    discardEditorDrafts();
    state.mode = "wall";
    state.inspectorTarget = "access";
    render({ preserveCanvas: true });
    showToast(t("messages.editorLocked"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

function updateTestResult() {
  const output = document.getElementById("tile-test-result");
  if (!output) return;
  const result = state.testResults.get(state.selectedTileId);
  document.getElementById("tile-test").disabled = Boolean(result?.running);
  output.className = "test-result";
  if (result) output.classList.add(result.running ? "is-running" : result.success ? "is-success" : "is-error");
  output.textContent = result ? sourceTestMessage(result) : t("messages.testNotRun");
}

async function testSelectedTile() {
  const tileId = state.selectedTileId;
  const tile = state.wall?.tiles.find(item => item.id === tileId);
  if (!tile || state.testResults.get(tileId)?.running) return;
  const pending = { running: true, message: t("messages.testRunning") };
  state.testResults.set(tileId, pending);
  updateTestResult();

  let result;
  try {
    result = await api(`/api/walls/${encodeURIComponent(state.wallId)}/tiles/${encodeURIComponent(tileId)}/test`, {
      method: "POST", body: JSON.stringify({ tile: getTileSource(tile) })
    });
  } catch (error) {
    result = { success: false, message: errorMessage(error, t("messages.testFailed")) };
  }
  // The inspector may have changed camera, source fields or session while awaiting a frame.
  if (state.testResults.get(tileId) !== pending) return;
  state.testResults.set(tileId, result);
  if (state.selectedTileId === tileId) updateTestResult();
}

function getTileSource(tile) {
  const draft = state.tileDrafts.get(tile.id) || {};
  const value = name => Object.prototype.hasOwnProperty.call(draft, name) ? draft[name] : tile[name];
  const host = String(value("host") || "").trim();
  const rawPort = value("port");
  const parsedPort = rawPort === "" || rawPort == null ? tile.port : Number(rawPort);
  const password = String(value("password") || "");
  const payload = {
    sourceRevision: value("sourceRevision"),
    enabled: Boolean(host) || (value("protocol") === "rtsp" && /^(rtsp|http):\/\//i.test(String(value("path")).trim())),
    protocol: String(value("protocol") || "rtsp"),
    host,
    port: Number.isFinite(parsedPort) ? parsedPort : tile.port,
    path: String(value("path") || ""),
    username: String(value("username") || ""),
    transport: String(value("transport") || "auto"),
    codec: String(value("codec") || "auto")
  };
  if (password) payload.password = password;
  return payload;
}

async function addVideo() {
  const index = state.wall?.tiles.length || 0;
  const wall = state.wall;
  const column = index % wall.gridColumns;
  const row = Math.floor(index / wall.gridColumns) % wall.gridRows;
  const tile = {
    title: `${t("labels.video")} ${index + 1}`,
    enabled: false,
    useWallTitle: true,
    showTitle: true,
    protocol: "rtsp",
    host: "",
    port: 554,
    path: "",
    username: "",
    transport: "auto",
    codec: "auto",
    column, row,
    columnSpan: 1,
    rowSpan: 1,
    sizeUnit: "percent",
    x: 100 * column / wall.gridColumns,
    y: 100 * row / wall.gridRows,
    width: 100 / wall.gridColumns,
    height: 100 / wall.gridRows,
    useWallAspect: true,
    aspect: "respectSource",
    borderWidth: 2,
    borderColor: ["#e7a346", "#5dbe91", "#7997e3", "#dc8068"][index % 4],
    titleBackgroundColor: ["#e7a346", "#5dbe91", "#7997e3", "#dc8068"][index % 4],
    titleBackground: "borderColor"
  };

  if (isFreeformWall(wall)) {
    const { items, bounds } = layoutContext(wall);
    const newItem = { tile: { sizeUnit: "percent", x: 0, y: 0, width: 50, height: 50 }, ratio: 0 };
    const boxes = arrange([...items, newItem], bounds);
    Object.assign(tile, toGeometry(boxes.at(-1), "percent", bounds));
  }
  try {
    const added = await api(`/api/walls/${encodeURIComponent(state.wallId)}/tiles`, {
      method: "POST",
      body: JSON.stringify(tile)
    });
    state.selectedTileId = added.id;
    state.inspectorTarget = "tile";
    await loadWall({ renderPage: false, refresh: false });
    if (!getVisibleTiles(state.wall).some(tile => tile.id === added.id)) {
      await savePresentation({ layout: layoutRequest(customLayout(state.wall)) });
      syncLayoutDrafts();
    }
    state.mode = "edit";
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.added"));
  } catch (error) {
    console.error(error);
    showToast(t("messages.saveFailed"));
  }
}

async function deleteSelectedTile() {
  if (!state.selectedTileId || !window.confirm(t("messages.deleteConfirm"))) return;
  try {
    await api(`/api/walls/${encodeURIComponent(state.wallId)}/tiles/${encodeURIComponent(state.selectedTileId)}`, {
      method: "DELETE"
    });
    state.tileDrafts.delete(state.selectedTileId);
    state.selectedTileId = null;
    await loadWall({ renderPage: false, refresh: false });
    state.mode = "edit";
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.deleted"));
  } catch (error) {
    console.error(error);
    showToast(t("messages.saveFailed"));
  }
}

function customLayout(wall) {
  const count = wall.tiles.length;
  if (count > 144) return { ...wall, layoutPreset: "freeform" };
  const gridColumns = Math.max(wall.gridColumns, Math.ceil(Math.sqrt(count)));
  const gridRows = Math.max(wall.gridRows, Math.ceil(count / gridColumns));
  return { ...wall, layoutPreset: "custom", gridColumns, gridRows };
}

function syncLayoutDrafts() {
  if (state.wallDraft) {
    delete state.wallDraft.gridColumns;
    delete state.wallDraft.gridRows;
  }
  // New placements take precedence over the old geometry fields captured by
  // an open inspector. Keep unsaved source and presentation fields.
  for (const draft of state.tileDrafts.values()) {
    for (const name of geometryFields) delete draft[name];
  }
}

async function applyLayout(layout) {
  const preset = layoutPresets[layout];
  if (!preset || !state.wall) return;
  const next = layout === "custom" ? customLayout(state.wall) : { ...state.wall, layoutPreset: layout };
  if (preset.positions) {
    next.gridColumns = preset.columns;
    next.gridRows = preset.rows;
    next.tiles = state.wall.tiles.map((tile, i) => ({ ...tile, ...preset.positions[i] }));
  }
  try {
    await savePresentation({ layout: layoutRequest(next) });
    syncLayoutDrafts();
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.saved"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function saveLayoutPreset() {
  if (!state.wall) return;
  const name = window.prompt(t("messages.presetNamePrompt"), t("messages.presetNameDefault"));
  if (!name?.trim()) return;
  try {
    await api(`/api/walls/${encodeURIComponent(state.wallId)}/presets`, {
      method: "POST",
      body: JSON.stringify({ name: name.trim() })
    });
    await loadWall({ renderPage: false, refresh: false });
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.presetSaved"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function applySavedLayout(presetId) {
  try {
    state.wall = await api(`/api/walls/${encodeURIComponent(state.wallId)}/presets/${encodeURIComponent(presetId)}/apply`, {
      method: "POST",
      body: "{}"
    });
    syncLayoutDrafts();
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.presetApplied"));
  } catch (error) {
    console.error(error);
    showToast(t("messages.saveFailed"));
  }
}

async function deleteSavedLayout(presetId) {
  if (!window.confirm(t("messages.presetDeleteConfirm"))) return;
  try {
    await api(`/api/walls/${encodeURIComponent(state.wallId)}/presets/${encodeURIComponent(presetId)}`, {
      method: "DELETE"
    });
    await loadWall({ renderPage: false, refresh: false });
    render({ preserveCanvas: true });
    await refreshStatuses();
    showToast(t("messages.presetDeleted"));
  } catch (error) {
    console.error(error);
    showToast(t("messages.saveFailed"));
  }
}

async function exportSavedLayouts() {
  try {
    const response = await fetch(`/api/walls/${encodeURIComponent(state.wallId)}/presets/export`);
    if (!response.ok) throw await createApiError(response);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${state.wallId}-layouts.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(t("messages.presetExported"));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.saveFailed")));
  }
}

async function importSavedLayouts(event) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;

  try {
    const payload = JSON.parse(await file.text());
    const presets = Array.isArray(payload) ? payload : payload.presets;
    if (!Array.isArray(presets) || presets.length === 0)
      throw new Error(t("messages.presetImportEmpty"));

    const conflictMode = document.getElementById("preset-conflict-mode")?.value || "rename";
    const wall = await api(`/api/walls/${encodeURIComponent(state.wallId)}/presets/import`, {
      method: "POST",
      body: JSON.stringify({ schemaVersion: 1, conflictMode, presets })
    });
    state.wall = wall;
    render({ preserveCanvas: true });
    showToast(t("messages.presetImported", { count: presets.length }));
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error, t("messages.presetImportFailed")));
  }
}

function squareLayout(size, name) {
  return {
    columns: size, rows: size, visibleCount: size * size,
    labelKey: `layouts.${name}`, tooltipKey: `tooltips.layout${name[0].toUpperCase()}${name.slice(1)}`,
    icon: `layout-${name}`,
    positions: Array.from({ length: size * size }, (_, i) => ({
      column: i % size, row: Math.floor(i / size), columnSpan: 1, rowSpan: 1
    }))
  };
}

const layoutPresets = {
  "1x1": squareLayout(1, "one"),
  "2x2": squareLayout(2, "two"),
  "3x3": squareLayout(3, "three"),
  "4x4": squareLayout(4, "four"),
  focus: { columns: 3, rows: 3, visibleCount: 4, labelKey: "layouts.focus", tooltipKey: "tooltips.layoutFocus", icon: "layout-focus", positions: [
    { column: 0, row: 0, columnSpan: 2, rowSpan: 3 },
    { column: 2, row: 0, columnSpan: 1, rowSpan: 1 },
    { column: 2, row: 1, columnSpan: 1, rowSpan: 1 },
    { column: 2, row: 2, columnSpan: 1, rowSpan: 1 }
  ] },
  twoPlusOne: { columns: 2, rows: 2, visibleCount: 3, labelKey: "layouts.twoPlusOne", tooltipKey: "tooltips.layoutTwoPlusOne", icon: "layout-two-plus-one", positions: [
    { column: 0, row: 0, columnSpan: 2, rowSpan: 1 },
    { column: 0, row: 1, columnSpan: 1, rowSpan: 1 },
    { column: 1, row: 1, columnSpan: 1, rowSpan: 1 }
  ] },
  custom: { visibleCount: null, labelKey: "layouts.custom", tooltipKey: "tooltips.layoutCustom", icon: "layout-custom" },
  freeform: { freeform: true, visibleCount: null, labelKey: "layouts.freeform", tooltipKey: "tooltips.layoutFreeform", icon: "resize" }
};

const layoutPresetOrder = Object.keys(layoutPresets);

function renderLayoutPresets() {
  const container = document.getElementById("layout-presets");
  if (!container) return;

  container.innerHTML = layoutPresetOrder.map(layout => {
    const preset = layoutPresets[layout];
    return `<button class="icon-button" type="button" data-layout="${layout}"
      data-label-key="${preset.labelKey}" data-tooltip-key="${preset.tooltipKey}" aria-pressed="false">
      <span data-icon="${preset.icon}" aria-hidden="true"></span>
    </button>`;
  }).join("");
  renderIcons(container);
}

const themePresetOrder = ["dark", "light", "graphite", "ocean", "forest", "amber", "signal", "highContrast"];

const themePresets = {
  dark: {
    backgroundColor: "#0d1114", foregroundColor: "#edf3f4", panelColor: "#151a1f", accentColor: "#e7a346",
    panelStrongColor: "#232c33", lineColor: "#303b43", mutedColor: "#9aa9ae", focusColor: "#f4bd68", colorScheme: "dark"
  },
  light: {
    backgroundColor: "#f2f5f6", foregroundColor: "#172026", panelColor: "#ffffff", accentColor: "#b86b18",
    panelStrongColor: "#e7ecee", lineColor: "#c6d0d4", mutedColor: "#5a6870", focusColor: "#8a4a08", colorScheme: "light"
  },
  graphite: {
    backgroundColor: "#20252a", foregroundColor: "#f3f5f5", panelColor: "#2b3238", accentColor: "#8db5d6",
    panelStrongColor: "#353e45", lineColor: "#46515a", mutedColor: "#aab4ba", focusColor: "#b8d4eb", colorScheme: "dark"
  },
  ocean: {
    backgroundColor: "#081d2c", foregroundColor: "#e4f5ff", panelColor: "#0f3046", accentColor: "#48bdd5",
    panelStrongColor: "#16435d", lineColor: "#27556a", mutedColor: "#91b3c0", focusColor: "#86e4f2", colorScheme: "dark"
  },
  forest: {
    backgroundColor: "#0c2119", foregroundColor: "#e7f5ed", panelColor: "#153a2b", accentColor: "#7bc98e",
    panelStrongColor: "#1e4b38", lineColor: "#2e6048", mutedColor: "#9ab9a7", focusColor: "#a8e0b5", colorScheme: "dark"
  },
  amber: {
    backgroundColor: "#24170b", foregroundColor: "#fff0cf", panelColor: "#3a260f", accentColor: "#f0af48",
    panelStrongColor: "#4b3216", lineColor: "#63441f", mutedColor: "#c0a57c", focusColor: "#ffd27e", colorScheme: "dark"
  },
  signal: {
    backgroundColor: "#241718", foregroundColor: "#fff1ef", panelColor: "#3a2528", accentColor: "#e27a6d",
    panelStrongColor: "#4b3033", lineColor: "#654246", mutedColor: "#c3a3a5", focusColor: "#ffb0a5", colorScheme: "dark"
  },
  highContrast: {
    backgroundColor: "#000000", foregroundColor: "#ffffff", panelColor: "#111111", accentColor: "#ffee00",
    panelStrongColor: "#1c1c1c", lineColor: "#ffffff", mutedColor: "#d9d9d9", focusColor: "#ffee00", colorScheme: "dark"
  }
};

function getVisibleTiles(wall = getWallRenderValues()) {
  const preset = layoutPresets[wall.layoutPreset] || layoutPresets["2x2"];
  if (isFreeformWall(wall)) return wall.tiles;
  const limit = preset.visibleCount ?? wall.tiles.length;
  return gridTiles(wall.tiles.slice(0, limit), wall.gridColumns, wall.gridRows);
}

function setMode(mode) {
  const nextMode = mode === "edit" ? "edit" : "wall";
  if (state.mode === "edit" && nextMode !== "edit") discardEditorDrafts();
  state.mode = nextMode;
  if (state.mode === "edit" && state.session.editorProtectionEnabled && !state.session.editor)
    state.inspectorTarget = "access";
  render({ preserveCanvas: true });
  if (nextMode === "wall") refreshStatuses();
}

function updateTileSelection() {
  document.querySelectorAll(".stream-tile").forEach(tile => {
    tile.setAttribute("aria-selected", String(tile.dataset.tileId === state.selectedTileId));
  });
}

async function refreshStatuses() {
  if (!state.wall || state.polling || document.hidden) return;
  state.polling = true;
  try {
    const current = state.wall;
    const query = state.mode === "wall" && current.revision ? "?since=" + encodeURIComponent(current.revision) : "";
    const result = await api(`/api/walls/${encodeURIComponent(state.wallId)}/status${query}`, { cache: "no-store" });
    if (current !== state.wall) return;
    const statuses = Array.isArray(result) ? result : result.statuses;
    state.statusByTile = new Map(statuses.map(status => [status.tileId, status]));
    // An edit or local save may have started while this poll was in flight.
    if (query && state.mode === "wall" && !state.savingPlacement && !Array.isArray(result)) {
      const { wall, editor, editorProtectionEnabled } = result;
      if (wall || editor !== state.session.editor || editorProtectionEnabled !== state.session.editorProtectionEnabled) {
        state.session = { editor, editorProtectionEnabled };
        if (wall) state.wall = wall;
        render({ preserveCanvas: true });
      }
    }
    document.querySelectorAll(".stream-tile").forEach(tileElement => {
      const status = state.statusByTile.get(tileElement.dataset.tileId);
      const player = state.players.get(tileElement.dataset.tileId);
      player?.observeStatus(status);
      const sourceError = status?.state?.toLowerCase() === "error" && status.error;
      const detail = sourceError || player?.localErrorDetail;
      const name = player?.reportedState || status?.state;
      setVisualTileStatus(tileElement, sourceError ? "error" : name, detail);
    });
  } catch (error) {
    console.debug("status refresh failed", error);
  } finally {
    state.polling = false;
  }
}

function handleVisibilityChange() {
  if (document.hidden) suspendPlayers();
  else { resumePlayers(); refreshStatuses(); }
}

function suspendPlayers() {
  for (const player of state.players.values()) player.suspend();
}

function resumePlayers() {
  if (document.hidden) return;
  for (const player of state.players.values()) player.resume();
}

function setVisualTileStatus(tileElement, stateName, detail) {
  const status = tileElement.querySelector(".tile-status");
  const tile = state.wall?.tiles.find(item => item.id === tileElement.dataset.tileId);
  const name = String(stateName || "idle").toLowerCase();
  const text = !tile?.host && !state.auth.readOnly ? t("status.configure")
    : tile.enabled && name === "error" ? detail || t("status.error") : t("status.noVideo");
  if (status.dataset.state !== name) status.dataset.state = name;
  if (status.textContent !== text) status.textContent = text;
  if (tile?.id === state.selectedTileId) {
    const label = document.getElementById("inspector-status");
    if (label) label.textContent = statusLabel(tile, name);
  }
}

function stopPlayers() {
  for (const player of state.players.values()) player.stop();
  state.players.clear();
}

function applyLabels(root) {
  root.querySelectorAll("[data-i18n]").forEach(element => {
    element.textContent = t(element.dataset.i18n);
  });
  root.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  });
  root.querySelectorAll("[data-label-key]").forEach(element => {
    const label = t(element.dataset.labelKey);
    element.setAttribute("aria-label", label);
    if (element.dataset.tooltipKey) element.dataset.tooltip = t(element.dataset.tooltipKey);
    if (element.closest(".layout-strip")) element.title = element.dataset.tooltip || label;
  });
  root.querySelectorAll("[data-placeholder-key]").forEach(element => {
    element.setAttribute("placeholder", t(element.dataset.placeholderKey));
  });
  renderIcons(root);
  wireTouchHints(root);
}

function renderIcons(root) {
  root.querySelectorAll("[data-icon]").forEach(element => {
    const name = element.dataset.icon;
    element.innerHTML = icon(name);
  });
}

function icon(name) {
  const pathName = iconAliases[name] || name;
  const className = iconClassName(name);
  return `<svg class="icon-svg icon-${className}" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[pathName] || iconPaths.circle}</svg>`;
}

function iconClassName(name) {
  return String(name || "circle")
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9-]/g, "-")
    .toLowerCase();
}

function wireTouchHints(root) {
  root.querySelectorAll("[data-tooltip]").forEach(element => {
    if (element.dataset.touchHintWired === "true") return;
    element.dataset.touchHintWired = "true";

    let timer = 0;
    let startX = 0;
    let startY = 0;

    const cancel = () => {
      window.clearTimeout(timer);
      timer = 0;
    };

    element.addEventListener("pointerdown", event => {
      if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
      startX = event.clientX;
      startY = event.clientY;
      cancel();
      timer = window.setTimeout(() => {
        timer = 0;
        showToast(element.dataset.tooltip, 1800);
      }, 550);
    });
    element.addEventListener("pointermove", event => {
      if (!timer || Math.hypot(event.clientX - startX, event.clientY - startY) > 8) cancel();
    });
    element.addEventListener("pointerup", cancel);
    element.addEventListener("pointercancel", cancel);
    element.addEventListener("pointerleave", cancel);
  });
}

function selectOptions(options, selected) {
  return options.map(([value, key]) => `<option value="${escapeAttribute(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(t(key))}</option>`).join("");
}

function statusLabel(tile, value) {
  if (tile?.host && !tile.enabled) return t("status.paused");
  const key = String(value || "idle").toLowerCase();
  return t(`status.${key}`);
}

function t(key, values = {}) {
  const value = key.split(".").reduce((current, segment) => current?.[segment], state.messages);
  if (typeof value !== "string" && isDevelopmentHost() && !missingLocaleKeys.has(`${state.locale}:${key}`)) {
    missingLocaleKeys.add(`${state.locale}:${key}`);
    console.warn(`Missing locale key: ${state.locale}.${key}`);
  }
  let result = typeof value === "string" ? value : key;
  Object.entries(values).forEach(([name, replacement]) => {
    result = result.replaceAll(`{{${name}}}`, String(replacement));
  });
  return result;
}

function isDevelopmentHost() {
  return window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "[::1]";
}

async function api(path, options = {}) {
  const generation = state.sessionGeneration;
  const request = { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } };
  const response = await fetch(path, request);
  if (generation !== state.sessionGeneration) throw new DOMException("Session ended", "AbortError");
  if (!response.ok) {
    const error = await createApiError(response);
    if (response.status === 401 && error.code === "authenticationRequired") {
      state.auth.enabled = true;
      showAccessGate(errorMessage(error, t("messages.authFailed")));
    } else if (response.status === 403 && error.code === "editorAccessRequired") {
      state.session = { editor: false, editorProtectionEnabled: true };
      state.inspectorTarget = "access";
      state.mode = "edit";
      render({ preserveCanvas: true });
    }
    throw error;
  }
  if (response.status === 204) return null;
  const result = await response.json();
  if (generation !== state.sessionGeneration) throw new DOMException("Session ended", "AbortError");
  return result;
}

async function createApiError(response) {
  const raw = await response.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    // Keep the original response text when the server did not return JSON.
  }
  const error = new Error(payload?.error || raw || `HTTP ${response.status}`);
  error.details = Array.isArray(payload?.errors) ? payload.errors : [];
  if (Array.isArray(payload?.details)) error.details.push(...payload.details);
  error.issues = Array.isArray(payload?.issues)
    ? payload.issues.filter(issue => typeof issue?.code === "string")
    : [];
  error.code = typeof payload?.code === "string" ? payload.code : "";
  error.status = response.status;
  return error;
}

function errorMessage(error, fallback) {
  const details = Array.isArray(error?.details) ? error.details : [];
  const issueDetails = Array.isArray(error?.issues)
    ? error.issues.map(localizeValidationIssue).filter(Boolean)
    : [];
  const localizedKey = error?.code ? `errors.${error.code}` : "";
  const localized = localizedKey ? t(localizedKey) : "";
  const heading = localized && localized !== localizedKey
    ? localized
    : error?.message || fallback;
  const extraDetails = (issueDetails.length > 0 ? issueDetails : details)
    .filter(detail => detail !== heading);
  return extraDetails.length > 0 ? `${heading} ${extraDetails.join(" ")}` : heading;
}

function localizeValidationIssue(issue) {
  if (!issue || typeof issue !== "object") return "";
  const values = { ...(issue.values || {}) };
  const tile = typeof values.tile === "string" ? values.tile : "";
  delete values.tile;
  const key = issue.code ? `errors.${issue.code}` : "";
  const localized = key ? t(key, values) : "";
  const message = localized && localized !== key ? localized : String(issue.message || "");
  return tile && message ? `${tile}: ${message}` : message;
}

function sourceTestMessage(result) {
  const issues = Array.isArray(result?.issues) ? result.issues : [];
  if (issues.length > 0) {
    const localized = issues.map(localizeValidationIssue).filter(Boolean);
    if (localized.length > 0) return localized.join(" ");
  }
  return result?.message || t("messages.testFailed");
}

function getWallId() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  return parts[1] ? decodeURIComponent(parts[1]) : "default";
}

function safeColor(value, fallback) {
  return /^#[0-9a-f]{3,8}$/i.test(String(value || "")) ? value : fallback;
}

function getActiveThemePreset(wall) {
  return themePresetOrder.find(key => ["backgroundColor", "foregroundColor", "panelColor", "accentColor"].every(name =>
    safeColor(wall?.[name], "").toLowerCase() === themePresets[key][name].toLowerCase())) || null;
}

function getThemeSurface(wall) {
  const backgroundColor = safeColor(wall?.backgroundColor, themePresets.dark.backgroundColor);
  const foregroundColor = safeColor(wall?.foregroundColor, themePresets.dark.foregroundColor);
  const panelColor = safeColor(wall?.panelColor, themePresets.dark.panelColor);
  const accentColor = safeColor(wall?.accentColor, themePresets.dark.accentColor);
  const preset = getActiveThemePreset(wall);
  const colorScheme = preset?.colorScheme || (getColorLuminance(backgroundColor) > 0.55 ? "light" : "dark");
  const fallback = colorScheme === "light" ? themePresets.light : themePresets.dark;

  return {
    backgroundColor,
    foregroundColor,
    panelColor,
    accentColor,
    panelStrongColor: preset?.panelStrongColor || fallback.panelStrongColor,
    lineColor: preset?.lineColor || fallback.lineColor,
    mutedColor: preset?.mutedColor || fallback.mutedColor,
    focusColor: preset?.focusColor || fallback.focusColor,
    colorScheme
  };
}

function getColorLuminance(value) {
  let hex = safeColor(value, "#0d1114").slice(1);
  if (hex.length === 3) hex = hex.split("").map(character => character + character).join("");
  hex = hex.slice(0, 6);
  const channels = [0, 2, 4].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map(channel => channel <= 0.03928
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

function showToast(message, duration = 2600) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => { toast.hidden = true; }, duration);
}
