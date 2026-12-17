import { canvasFontReady } from "../canvas-font";
import { covered } from "../covered";
import {
  BIOMES,
  calculateHikeStats,
  cloneHike,
  createDefaultHike,
  generateTerrainProfile,
  normalizeHikeState,
  randomizeHike,
  resizeTerrainForDistance,
  suggestFeaturePosition,
  trailFeatureById,
  type BiomeId,
  type FeatureId,
  type HikeState,
  type LightId,
  type PlacedFeature,
  type SeasonId,
  type WeatherId,
} from "./hiking-model";
import {
  POSTMARK,
  darkUnderPostmark,
  makePostmark,
  pointOnTrail,
  postmarkCentre,
  renderHikePostcard,
  renderHikeScene,
  stampPostcard,
  terrainElevationFromCanvasY,
  terrainAnchorPoint,
  lakeSurface,
  momentColors,
  renderMomentArt,
} from "./hiking-renderer";
import { prefersReducedMotion, stamp, stampLandFrames } from "@/lib/motion";
import {
  COUNT_OFF_MS,
  countOffDelay,
  countOffFrames,
  createDrops,
} from "./hiking-drop";

const STORAGE_KEY = "trail-studio-v2";
const LEGACY_STORAGE_KEY = "trail-studio-v1";
const MAX_HISTORY = 32;
const MAX_MOMENTS = 10;
const FULL_NOTE = "Trail full. Remove a moment below to add another.";

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing hike builder element: ${selector}`);
  return element;
}

function loadState(): HikeState {
  try {
    const saved =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    return saved ? normalizeHikeState(JSON.parse(saved)) : createDefaultHike();
  } catch {
    return createDefaultHike();
  }
}

function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return slug || "my-imagined-trail";
}

function statesMatch(first: HikeState, second: HikeState): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

export function initHikeBuilder(root: HTMLElement): void {
  const canvas = required<HTMLCanvasElement>(root, "[data-hike-canvas]");
  const regionLabel = required<HTMLElement>(root, "[data-hike-region-label]");
  const stageStat = required<HTMLElement>(root, "[data-hike-stage-stat]");
  const saveState = required<HTMLElement>(root, "[data-hike-save-state]");
  const itinerary = required<HTMLElement>(root, "[data-hike-itinerary]");
  const featureCount = required<HTMLElement>(root, "[data-hike-feature-count]");
  const terrainControls = required<HTMLElement>(
    root,
    "[data-hike-terrain-controls]",
  );
  const terrainSummary = required<HTMLElement>(
    root,
    "[data-hike-terrain-summary]",
  );
  const nameInput = required<HTMLInputElement>(root, "[data-hike-name]");
  const distanceInput = required<HTMLInputElement>(
    root,
    "[data-hike-distance]",
  );
  const distanceLabel = required<HTMLElement>(
    root,
    "[data-hike-distance-label]",
  );
  const distanceStat = required<HTMLElement>(root, "[data-hike-distance-stat]");
  const gainStat = required<HTMLElement>(root, "[data-hike-gain-stat]");
  const effortStat = required<HTMLElement>(root, "[data-hike-effort-stat]");
  const seasonSelect = required<HTMLSelectElement>(root, "[data-hike-season]");
  const weatherSelect = required<HTMLSelectElement>(
    root,
    "[data-hike-weather]",
  );
  const undoButton = required<HTMLButtonElement>(root, "[data-hike-undo]");
  const shuffleButton = required<HTMLButtonElement>(
    root,
    "[data-hike-shuffle]",
  );
  const resetButton = required<HTMLButtonElement>(root, "[data-hike-reset]");
  const walkButton = required<HTMLButtonElement>(root, "[data-hike-walk]");
  const walkLabel = required<HTMLElement>(walkButton, "span");
  const developButton = required<HTMLButtonElement>(
    root,
    "[data-hike-develop]",
  );
  const dialog = required<HTMLDialogElement>(root, "[data-hike-dialog]");
  const dialogTitle = required<HTMLElement>(root, "[data-hike-dialog-title]");
  const closeButton = required<HTMLButtonElement>(root, "[data-hike-close]");
  const postcard = required<HTMLCanvasElement>(root, "[data-hike-postcard]");
  const shareButton = required<HTMLButtonElement>(root, "[data-hike-share]");
  const downloadButton = required<HTMLButtonElement>(
    root,
    "[data-hike-download]",
  );
  const exportStatus = required<HTMLElement>(root, "[data-hike-export-status]");

  // Drawn on the CPU. On the GPU each full drawing of the trail took 100 to
  // 170 ms there, and the hobby card's opening scene, drawn by a worker on
  // the same GPU thread, stalled behind it (2026-12-17).
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;
  const ctx: CanvasRenderingContext2D = context;

  const biomeButtons =
    root.querySelectorAll<HTMLButtonElement>("[data-hike-biome]");
  const featureButtons = root.querySelectorAll<HTMLButtonElement>(
    "[data-hike-feature]",
  );
  const lightButtons =
    root.querySelectorAll<HTMLButtonElement>("[data-hike-light]");
  const colorButtons =
    root.querySelectorAll<HTMLButtonElement>("[data-hike-color]");
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let state = loadState();
  let activeAnchor: number | null = null;
  let hoveredAnchor: number | null = null;
  let activePlacedFeatureId: string | null = null;
  let hoveredPlacedFeatureId: string | null = null;
  let dragSnapshot: HikeState | null = null;
  let continuousSnapshot: HikeState | null = null;
  let hikerProgress: number | null = null;
  let walkingSince: number | null = null;
  let cssWidth = 0;
  let cssHeight = 0;
  let dpr = 1;
  let saveTimer = 0;
  let raf = 0;
  let lastFrame = 0;
  let onscreen = true;
  const undoStack: HikeState[] = [];

  // Trail moments thrown from their buttons onto the trail (hiking-drop.ts).
  const drops = createDrops({
    canvas,
    view: () => ({ width: cssWidth, height: cssHeight, dpr }),
    state: () => state,
    ground: (drawn, x) => pointOnTrail(drawn, x, cssWidth, cssHeight),
    art: (artCtx, drawn, feature) =>
      renderMomentArt(artCtx, drawn, feature, cssWidth, cssHeight),
    ink: (drawn) => momentColors(drawn),
    lake: (drawn, feature) => lakeSurface(drawn, feature, cssWidth, cssHeight),
    onLand: ({ type, x, id }) => commitFeature(type, x, id, true),
    onBounce: () => showFull(),
  });

  /**
   * One more moment than the trail holds bounced off. Say so where the eye
   * is: a "Full" stamp on the scene, the ten moments on the trail nudging in
   * turn, and the line under the scene saying how to make room.
   */
  let countOff: Animation[] = [];
  /** A note that stays under the scene until the next change, in place of
   *  "Saved on this device": the trail being full. */
  let heldNote = "";
  function showFull(): void {
    heldNote = FULL_NOTE;
    saveState.textContent = FULL_NOTE;
    const stage = canvas.parentElement;
    if (stage)
      stamp(stage, "Full", {
        unit: `${MAX_MOMENTS} of ${MAX_MOMENTS}`,
        className: "stamp-ink hike-full-stamp",
      });
    if (reduceMotion || prefersReducedMotion()) return;
    for (const run of countOff) run.cancel();
    countOff = [];
    itinerary
      .querySelectorAll<HTMLElement>(".hike-tag")
      .forEach((tag, index) => {
        if (typeof tag.animate !== "function") return;
        countOff.push(
          tag.animate(countOffFrames(), {
            duration: COUNT_OFF_MS,
            delay: countOffDelay(index),
          }),
        );
      });
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    saveState.textContent = "Local save unavailable";
  }

  function remember(snapshot: HikeState): void {
    if (statesMatch(snapshot, state)) return;
    undoStack.push(snapshot);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    undoButton.disabled = undoStack.length === 0;
  }

  function scheduleSave(): void {
    heldNote = "";
    saveState.textContent = "Saving locally...";
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        saveState.textContent = heldNote || "Saved on this device";
      } catch {
        saveState.textContent = "Local save unavailable";
      }
    }, 180);
  }

  function resetWalk(): void {
    walkingSince = null;
    hikerProgress = null;
    walkButton.disabled = false;
    walkLabel.textContent = "Walk the trail";
  }

  function render(now = performance.now()): void {
    if (!cssWidth || !cssHeight) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    // A moment that's just landed draws its ground part way reshaped and
    // its art coming in (hiking-drop.ts). Everything else as it is.
    const drawn = drops.drawn(state, now);
    renderHikeScene(ctx, drawn, {
      width: cssWidth,
      height: cssHeight,
      mode: "builder",
      now,
      hikerProgress,
      activeAnchor,
      hoveredAnchor,
      activeFeatureId: activePlacedFeatureId,
      hoveredFeatureId: hoveredPlacedFeatureId,
      landing: drops.painter(drawn, now),
    });
    drops.paintBits(ctx, now);
  }

  function syncComputed(): void {
    const biome = BIOMES.find((item) => item.id === state.biome) ?? BIOMES[0];
    const stats = calculateHikeStats(state);
    regionLabel.textContent = biome.label;
    const peaks = state.terrain.filter(
      (height, index) =>
        index > 0 &&
        index < state.terrain.length - 1 &&
        height > state.terrain[index - 1] &&
        height > state.terrain[index + 1],
    ).length;
    stageStat.textContent = `${stats.distanceMiles.toFixed(1)} mi · ${peaks} ${peaks === 1 ? "mountain" : "mountains"} · ${stats.elevationFeet.toLocaleString("en-US")} ft`;
    distanceLabel.textContent = `${stats.distanceMiles.toFixed(1)} mi`;
    distanceStat.textContent = stats.distanceMiles.toFixed(1);
    gainStat.textContent = stats.elevationFeet.toLocaleString("en-US");
    effortStat.textContent = stats.effort;
    dialogTitle.textContent = state.routeName;
    canvas.setAttribute(
      "aria-label",
      `${state.routeName}, an editable ${biome.label} landscape with ${state.features.length} trail moments`,
    );
  }

  function syncItinerary(): void {
    itinerary.replaceChildren();
    const sorted = [...state.features].sort(
      (first, second) => first.x - second.x,
    );
    for (const feature of sorted) {
      const details = trailFeatureById(feature.type);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "hike-tag";
      button.setAttribute("aria-label", `Remove ${details.label}`);
      button.title = `${details.effect}. Click to remove.`;
      const label = document.createElement("span");
      label.textContent = details.label;
      const remove = document.createElement("span");
      remove.className = "hike-tag-x";
      remove.setAttribute("aria-hidden", "true");
      remove.textContent = "×";
      button.append(label, remove);
      button.addEventListener("click", () => {
        const next = cloneHike(state);
        next.features = next.features.filter((item) => item.id !== feature.id);
        applyState(next);
      });
      itinerary.append(button);
    }
    if (sorted.length === 0) {
      const empty = document.createElement("span");
      empty.className = "hike-empty";
      empty.textContent = "An open trail";
      itinerary.append(empty);
    }
    const full = state.features.length >= MAX_MOMENTS;
    featureCount.textContent = full
      ? `Full · ${MAX_MOMENTS} / ${MAX_MOMENTS} moments`
      : `${state.features.length} / ${MAX_MOMENTS} moments`;
    // A full trail shows on the buttons before anyone presses one: their "+"
    // fades, and a screen reader hears the count with each button.
    root.classList.toggle("is-full", full);
    featureButtons.forEach((button) => {
      if (full) button.setAttribute("aria-describedby", featureCount.id);
      else button.removeAttribute("aria-describedby");
    });
  }

  function terrainControlLabel(index: number): string {
    if (index === 0) return "Trailhead";
    if (index === state.terrain.length - 1) return "Finish";
    const before = state.terrain[index - 1];
    const current = state.terrain[index];
    const after = state.terrain[index + 1];
    if (current > before && current > after) {
      const summit = state.terrain
        .slice(1, index + 1)
        .filter((height, position) => {
          const absolute = position + 1;
          return (
            height > state.terrain[absolute - 1] &&
            height > state.terrain[absolute + 1]
          );
        }).length;
      return `Summit ${summit}`;
    }
    if (current < before && current < after) return "Saddle";
    return index < state.terrain.length / 2 ? "Approach" : "Descent";
  }

  function syncTerrainControls(): HTMLInputElement[] {
    terrainSummary.textContent = `Fine-tune ${state.terrain.length} terrain points`;
    const existing = terrainControls.querySelectorAll<HTMLInputElement>(
      "[data-hike-terrain]",
    );
    if (existing.length !== state.terrain.length) {
      terrainControls.replaceChildren();
      state.terrain.forEach((height, index) => {
        const label = document.createElement("label");
        label.className = "hike-point";
        const name = document.createElement("span");
        name.textContent = terrainControlLabel(index);
        const input = document.createElement("input");
        input.type = "range";
        input.className = "range";
        input.min = "8";
        input.max = "96";
        input.value = String(Math.round(height * 100));
        input.dataset.hikeTerrain = String(index);
        input.setAttribute("aria-label", name.textContent);
        label.append(name, input);
        terrainControls.append(label);
      });
    }
    const inputs = Array.from(
      terrainControls.querySelectorAll<HTMLInputElement>("[data-hike-terrain]"),
    );
    inputs.forEach((input, index) => {
      input.value = String(Math.round(state.terrain[index] * 100));
      const label = input.previousElementSibling;
      const controlLabel = terrainControlLabel(index);
      if (label) label.textContent = controlLabel;
      input.setAttribute("aria-label", controlLabel);
    });
    return inputs;
  }

  function syncUI(): void {
    // Landscape and light are radio groups (.utabs); the bar follows
    // aria-checked, so setting it here also moves the underline.
    biomeButtons.forEach((button) => {
      button.setAttribute(
        "aria-checked",
        String(button.dataset.hikeBiome === state.biome),
      );
    });
    lightButtons.forEach((button) => {
      button.setAttribute(
        "aria-checked",
        String(button.dataset.hikeLight === state.light),
      );
    });
    colorButtons.forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.hikeColor === state.hikerColor),
      );
    });
    syncTerrainControls();
    if (document.activeElement !== nameInput) nameInput.value = state.routeName;
    distanceInput.value = String(state.distance);
    seasonSelect.value = state.season;
    weatherSelect.value = state.weather;
    undoButton.disabled = undoStack.length === 0;
    syncComputed();
    syncItinerary();
  }

  function applyState(
    next: HikeState,
    snapshot = cloneHike(state),
    landed = false,
  ): void {
    // Anything else that changes the trail finishes the landings first.
    if (!landed) drops.settle();
    state = normalizeHikeState(next);
    remember(snapshot);
    resetWalk();
    syncUI();
    scheduleSave();
    // A landing is drawn by the frame loop, which runs every frame while one
    // plays, so the scene isn't drawn twice in the frame it lands.
    if (!landed) render();
  }

  function beginContinuous(): void {
    if (!continuousSnapshot) continuousSnapshot = cloneHike(state);
  }

  function finishContinuous(): void {
    if (continuousSnapshot) remember(continuousSnapshot);
    continuousSnapshot = null;
    syncUI();
  }

  function fit(): void {
    const width =
      canvas.clientWidth || canvas.parentElement?.clientWidth || 720;
    const height =
      canvas.clientHeight ||
      Math.max(288, Math.min(608, Math.round(width * 0.58)));
    cssWidth = width;
    cssHeight = height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    render();
  }

  function nearestAnchor(x: number, y: number): number | null {
    let nearest: number | null = null;
    let distance = 30;
    for (let index = 0; index < state.terrain.length; index += 1) {
      const point = terrainAnchorPoint(state, index, cssWidth, cssHeight);
      const candidate = Math.hypot(point.x - x, point.y - y);
      if (candidate < distance) {
        distance = candidate;
        nearest = index;
      }
    }
    return nearest;
  }

  function nearestPlacedFeature(x: number, y: number): string | null {
    let nearest: string | null = null;
    let distance = 34;
    for (const feature of state.features) {
      const point = pointOnTrail(state, feature.x, cssWidth, cssHeight);
      const candidate = Math.hypot(point.x - x, point.y - y);
      if (candidate < distance) {
        distance = candidate;
        nearest = feature.id;
      }
    }
    return nearest;
  }

  function pointerPosition(event: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function updateDraggedAnchor(y: number): void {
    if (activeAnchor == null) return;
    const elevation = terrainElevationFromCanvasY(state, y, cssHeight);
    state.terrain[activeAnchor] = elevation;
    state = normalizeHikeState(state);
    resetWalk();
    syncUI();
    scheduleSave();
    render();
  }

  function updateDraggedFeature(x: number): void {
    if (!activePlacedFeatureId) return;
    const feature = state.features.find(
      (item) => item.id === activePlacedFeatureId,
    );
    if (!feature) return;
    feature.x = Math.min(0.93, Math.max(0.07, x / cssWidth));
    resetWalk();
    syncComputed();
    scheduleSave();
    render();
  }

  /** The trail with the moments still in the air already on it, so each
   *  new press picks its spot as it would once those have landed. */
  function withInAir(): HikeState {
    const inAir = drops.inAir;
    if (!inAir.length) return state;
    return { ...state, features: [...state.features, ...inAir] };
  }

  /** Press order of the moments sent out, so a short flight that lands
   *  first still takes its place behind the ones pressed before it. */
  const pressOrder = new Map<string, number>();
  let presses = 0;

  function inPressOrder(features: PlacedFeature[], feature: PlacedFeature) {
    const order = pressOrder.get(feature.id);
    const after =
      order == null
        ? -1
        : features.findIndex((f) => (pressOrder.get(f.id) ?? -1) > order);
    if (after < 0) features.push(feature);
    else features.splice(after, 0, feature);
  }

  function commitFeature(
    type: FeatureId,
    x: number,
    id: string,
    landed = false,
  ): void {
    const next = cloneHike(state);
    inPressOrder(next.features, { id, type, x });
    // Landing mid-drag: the step undo takes back is the trail as it was
    // before the drag, and undoing the drag keeps the moment.
    const held = landed ? (dragSnapshot ?? continuousSnapshot) : null;
    const before = cloneHike(held ?? state);
    if (landed && dragSnapshot)
      inPressOrder(dragSnapshot.features, { id, type, x });
    if (landed && continuousSnapshot)
      inPressOrder(continuousSnapshot.features, { id, type, x });
    applyState(next, before, landed);
    const label = trailFeatureById(type).label;
    if (state.features.length >= MAX_MOMENTS) {
      // The one that fills the trail says so, before anyone presses an
      // eleventh.
      heldNote = `${label} added. That fills the trail at ten moments.`;
      saveState.textContent = heldNote;
    } else {
      saveState.textContent = `${label} added. Drag it in the scene to move it.`;
    }
  }

  /**
   * Add a moment the way the visitor asked for it: thrown out of the button
   * they pressed to land on its spot, or just there under reduced motion.
   */
  function addFeature(type: FeatureId, x?: number, button?: HTMLElement): void {
    const animate =
      !reduceMotion && !prefersReducedMotion() && button != null && x == null;
    const planned = withInAir();
    if (planned.features.length >= MAX_MOMENTS) {
      // No room. It still goes over, then hops off and falls away, and the
      // bounce says why (showFull).
      if (animate) {
        drops.launch({
          type,
          x: suggestFeaturePosition(planned, type),
          id: "",
          button,
          overflow: true,
        });
        return;
      }
      showFull();
      return;
    }
    const normalizedX =
      x == null
        ? suggestFeaturePosition(planned, type)
        : Math.min(0.93, Math.max(0.07, x / cssWidth));
    const id = `${type}-${state.seed.toString(36)}-${Date.now().toString(36)}`;
    if (!animate) {
      commitFeature(type, normalizedX, id);
      return;
    }
    pressOrder.set(id, presses++);
    drops.launch({ type, x: normalizedX, id, button });
  }

  biomeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.hikeBiome as BiomeId;
      const oldBiome =
        BIOMES.find((item) => item.id === state.biome) ?? BIOMES[0];
      const newBiome = BIOMES.find((item) => item.id === id) ?? BIOMES[0];
      const next = cloneHike(state);
      next.biome = id;
      next.terrain = generateTerrainProfile(id, next.distance, next.seed);
      // Saved trails may still hold the old Title Case default, so compare
      // without case to keep renaming those along with the biome.
      if (next.routeName.toLowerCase() === oldBiome.defaultTitle.toLowerCase())
        next.routeName = newBiome.defaultTitle;
      applyState(next);
    });
  });

  featureButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const selected = button.dataset.hikeFeature as FeatureId;
      addFeature(selected, undefined, button);
    });
  });

  lightButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const next = cloneHike(state);
      next.light = button.dataset.hikeLight as LightId;
      applyState(next);
    });
  });

  colorButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const next = cloneHike(state);
      next.hikerColor = button.dataset.hikeColor ?? next.hikerColor;
      applyState(next);
    });
  });

  seasonSelect.addEventListener("change", () => {
    const next = cloneHike(state);
    next.season = seasonSelect.value as SeasonId;
    applyState(next);
  });

  weatherSelect.addEventListener("change", () => {
    const next = cloneHike(state);
    next.weather = weatherSelect.value as WeatherId;
    applyState(next);
  });

  distanceInput.addEventListener("pointerdown", beginContinuous);
  distanceInput.addEventListener("focus", beginContinuous);
  distanceInput.addEventListener("blur", () => {
    if (continuousSnapshot) finishContinuous();
  });

  distanceInput.addEventListener("input", () => {
    state = resizeTerrainForDistance(state, Number(distanceInput.value));
    resetWalk();
    syncUI();
    scheduleSave();
    render();
  });
  distanceInput.addEventListener("change", finishContinuous);

  terrainControls.addEventListener("pointerdown", (event) => {
    if (event.target instanceof HTMLInputElement) beginContinuous();
  });
  terrainControls.addEventListener("focusin", (event) => {
    if (event.target instanceof HTMLInputElement) beginContinuous();
  });
  terrainControls.addEventListener("focusout", () => {
    if (continuousSnapshot) finishContinuous();
  });
  terrainControls.addEventListener("input", (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const index = Number(event.target.dataset.hikeTerrain);
    state.terrain[index] = Number(event.target.value) / 100;
    resetWalk();
    syncComputed();
    scheduleSave();
    render();
  });
  terrainControls.addEventListener("change", finishContinuous);

  nameInput.addEventListener("focus", beginContinuous);
  nameInput.addEventListener("input", () => {
    state.routeName = nameInput.value.slice(0, 48) || "My imagined trail";
    dialogTitle.textContent = state.routeName;
    scheduleSave();
  });
  nameInput.addEventListener("change", () => {
    state = normalizeHikeState(state);
    finishContinuous();
  });
  nameInput.addEventListener("blur", () => {
    if (continuousSnapshot) finishContinuous();
  });

  canvas.addEventListener("pointerdown", (event) => {
    const point = pointerPosition(event);
    const feature = nearestPlacedFeature(point.x, point.y);
    if (feature) {
      drops.settle();
      activePlacedFeatureId = feature;
      dragSnapshot = cloneHike(state);
      canvas.dataset.dragging = "moment";
      canvas.setPointerCapture(event.pointerId);
      updateDraggedFeature(point.x);
      return;
    }
    const anchor = nearestAnchor(point.x, point.y);
    if (anchor != null) {
      activeAnchor = anchor;
      dragSnapshot = cloneHike(state);
      canvas.dataset.dragging = "terrain";
      canvas.setPointerCapture(event.pointerId);
      updateDraggedAnchor(point.y);
      return;
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const point = pointerPosition(event);
    if (activePlacedFeatureId) {
      updateDraggedFeature(point.x);
      return;
    }
    if (activeAnchor != null) {
      updateDraggedAnchor(point.y);
      return;
    }
    const nextFeature = nearestPlacedFeature(point.x, point.y);
    const nextAnchor = nextFeature ? null : nearestAnchor(point.x, point.y);
    if (
      nextAnchor !== hoveredAnchor ||
      nextFeature !== hoveredPlacedFeatureId
    ) {
      hoveredAnchor = nextAnchor;
      hoveredPlacedFeatureId = nextFeature;
      canvas.dataset.moment = nextFeature ? "true" : "false";
      render();
    }
  });

  function finishDrag(event?: PointerEvent): void {
    if (activeAnchor == null && !activePlacedFeatureId) return;
    if (event && canvas.hasPointerCapture(event.pointerId))
      canvas.releasePointerCapture(event.pointerId);
    activeAnchor = null;
    activePlacedFeatureId = null;
    delete canvas.dataset.dragging;
    if (dragSnapshot) remember(dragSnapshot);
    dragSnapshot = null;
    syncUI();
    render();
  }

  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);
  canvas.addEventListener("pointerleave", () => {
    if (
      activeAnchor == null &&
      !activePlacedFeatureId &&
      (hoveredAnchor != null || hoveredPlacedFeatureId)
    ) {
      hoveredAnchor = null;
      hoveredPlacedFeatureId = null;
      delete canvas.dataset.moment;
      render();
    }
  });

  canvas.addEventListener("focus", () => {
    if (hoveredAnchor == null) hoveredAnchor = 2;
    render();
  });
  canvas.addEventListener("blur", () => {
    if (activeAnchor == null) hoveredAnchor = null;
    render();
  });
  canvas.addEventListener("keydown", (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    const current = hoveredAnchor ?? 2;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      hoveredAnchor = Math.min(
        state.terrain.length - 1,
        Math.max(0, current + (event.key === "ArrowLeft" ? -1 : 1)),
      );
      render();
      return;
    }
    const next = cloneHike(state);
    next.terrain[current] = Math.min(
      0.96,
      Math.max(
        0.08,
        next.terrain[current] + (event.key === "ArrowUp" ? 0.03 : -0.03),
      ),
    );
    applyState(next);
    hoveredAnchor = current;
  });

  undoButton.addEventListener("click", () => {
    const previous = undoStack.pop();
    if (!previous) return;
    drops.settle();
    state = normalizeHikeState(previous);
    resetWalk();
    syncUI();
    scheduleSave();
    render();
  });

  shuffleButton.addEventListener("click", () => {
    drops.clear();
    const nextSeed = (Math.imul(state.seed + 1, 1664525) + 1013904223) >>> 0;
    applyState(randomizeHike(state, nextSeed));
  });

  resetButton.addEventListener("click", () => {
    drops.clear();
    activePlacedFeatureId = null;
    hoveredPlacedFeatureId = null;
    applyState(createDefaultHike());
  });

  walkButton.addEventListener("click", () => {
    if (reduceMotion) {
      hikerProgress = 1;
      walkLabel.textContent = "At the finish";
      render();
      return;
    }
    walkingSince = performance.now();
    hikerProgress = 0;
    walkButton.disabled = true;
    walkLabel.textContent = "Walking...";
  });

  // The print the postcard develops in (PixelHike.astro). Optional, so the
  // builder still works without it.
  const print = root.querySelector<HTMLElement>("[data-hike-print]");

  /**
   * Once the print is up, a postmark with the trail's name and today's date
   * slams onto its top right corner. It's painted into the postcard canvas
   * as it lands, so the PNG keeps it. A copy does the slam over the print.
   */
  let landing: HTMLCanvasElement | null = null;
  function postmark(animate: boolean): void {
    landing?.remove();
    landing = null;
    const mark = makePostmark(
      state.routeName,
      new Date(),
      darkUnderPostmark(postcard),
      state.seed,
    );
    if (!animate || !print || typeof mark.animate !== "function") {
      stampPostcard(postcard, mark);
      return;
    }
    // The copy, placed over the print exactly where the canvas will get it.
    const centre = postmarkCentre(mark);
    const tilt = (POSTMARK.tilt * 180) / Math.PI;
    mark.className = "hike-postmark";
    mark.setAttribute("aria-hidden", "true");
    mark.style.left = `${((POSTMARK.x - centre.x) / postcard.width) * 100}%`;
    mark.style.top = `${((POSTMARK.y - centre.y) / postcard.height) * 100}%`;
    mark.style.width = `${(mark.width / postcard.width) * 100}%`;
    mark.style.transformOrigin = `${(centre.x / mark.width) * 100}% 50%`;
    mark.style.transform = `rotate(${tilt}deg)`;
    print.append(mark);
    landing = mark;
    mark
      .animate(stampLandFrames(tilt), { duration: 300, fill: "backwards" })
      .finished.then(
        () => {
          if (landing !== mark) return;
          stampPostcard(postcard, mark);
          mark.remove();
          landing = null;
        },
        () => mark.remove(),
      );
  }

  const DEVELOPING = "Developing at 2,400 × 1,600...";
  function createPostcard(): void {
    exportStatus.textContent = DEVELOPING;
    dialogTitle.textContent = state.routeName;
    if (!dialog.open) dialog.showModal();
    // The type is Libre Franklin, so the print waits for it: drawn sooner,
    // the PNG would keep a fallback face.
    void canvasFontReady().then(() => requestAnimationFrame(develop));
  }

  function develop(): void {
    renderHikePostcard(postcard, state);
    const done = () => {
      // Download or Share may have updated the status mid-develop.
      if (exportStatus.textContent !== DEVELOPING) return;
      exportStatus.textContent = "Rendered on your device at 2,400 × 1,600.";
    };
    if (!print || reduceMotion) {
      postmark(false);
      done();
      return;
    }
    // Restart the develop even when the dialog is already open.
    landing?.remove();
    landing = null;
    print.classList.remove("developing");
    void print.offsetWidth;
    print.classList.add("developing");
    postcard.addEventListener(
      "animationend",
      () => {
        postmark(true);
        done();
      },
      { once: true },
    );
  }

  developButton.addEventListener("click", createPostcard);
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  function postcardBlob(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      postcard.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The postcard could not be encoded."));
      }, "image/png");
    });
  }

  downloadButton.addEventListener("click", async () => {
    try {
      exportStatus.textContent = "Preparing download...";
      const blob = await postcardBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slugify(state.routeName)}-postcard.png`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      exportStatus.textContent = "Postcard downloaded.";
    } catch {
      exportStatus.textContent = "The postcard could not be downloaded.";
    }
  });

  let supportsFileShare = false;
  try {
    const testFile = new File(["trail"], "trail.txt", { type: "text/plain" });
    supportsFileShare =
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [testFile] });
  } catch {
    supportsFileShare = false;
  }
  shareButton.hidden = !supportsFileShare;

  shareButton.addEventListener("click", async () => {
    try {
      exportStatus.textContent = "Preparing to share...";
      const blob = await postcardBlob();
      const file = new File(
        [blob],
        `${slugify(state.routeName)}-postcard.png`,
        { type: "image/png" },
      );
      await navigator.share({
        title: state.routeName,
        text: "An imagined hike I built, as a postcard",
        files: [file],
      });
      exportStatus.textContent = "Postcard shared.";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        exportStatus.textContent = "Share canceled.";
      } else {
        exportStatus.textContent =
          "Sharing is unavailable. Download the PNG instead.";
      }
    }
  });

  function frame(now: number): void {
    // Not under a scene that's still playing (src/lib/covered.ts).
    // 25 frames a second for the walk and the clouds, every frame while a
    // moment is landing.
    if (
      onscreen &&
      !document.hidden &&
      !covered() &&
      (now - lastFrame >= 40 || drops.busy(now))
    ) {
      if (walkingSince != null) {
        const progress = Math.min(1, (now - walkingSince) / 6200);
        hikerProgress = progress * progress * (3 - 2 * progress);
        if (progress >= 1) {
          walkingSince = null;
          walkButton.disabled = false;
          walkLabel.textContent = "Walk again";
        }
      }
      render(now);
      lastFrame = now;
    }
    raf = requestAnimationFrame(frame);
  }

  const resizeObserver = new ResizeObserver(fit);
  resizeObserver.observe(canvas.parentElement ?? canvas);
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      onscreen = entries.some((entry) => entry.isIntersecting);
    },
    { threshold: 0.03 },
  );
  intersectionObserver.observe(canvas);

  syncUI();
  fit();
  if (!reduceMotion) raf = requestAnimationFrame(frame);
  else render(0);
  // The trail's labels are Libre Franklin; once it's in, draw them again.
  void canvasFontReady().then(() => render());

  window.addEventListener(
    "pagehide",
    () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
    },
    { once: true },
  );
}
