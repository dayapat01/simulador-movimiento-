const COLORS = ["#789a43", "#d27b50", "#5687a3", "#9a72ac", "#c49944", "#567e73"];
const MAX_SCENARIOS = COLORS.length - 1;
const AIR_DENSITY = 1.225;
const DRAG_COEFFICIENT = 0.47;
const INTEGRATION_STEP = 0.01;
const MAX_SIMULATION_TIME = 60;
const CHART_OPTIONS = {
  height: { title: "Altura", unit: "m" },
  horizontalPosition: { title: "Posición horizontal", unit: "m" },
  velocity: { title: "Velocidad vertical", unit: "m/s" },
  horizontalVelocity: { title: "Velocidad horizontal", unit: "m/s" },
};
const INITIAL_VALUES = {
  mass: 2,
  initialVelocity: 12,
  horizontalVelocity: 8,
  acceleration: 0,
  horizontalAcceleration: 0,
  force: 0,
  gravity: 9.81,
  area: 0.05,
  initialHeight: 0,
};

const form = document.querySelector("#parameters-form");
const formMessage = document.querySelector("#form-message");
const animationCanvas = document.querySelector("#animation-canvas");
const chartCanvas = document.querySelector("#chart-canvas");
const playButton = document.querySelector("#play-button");
const resetButton = document.querySelector("#reset-button");
const saveScenarioButton = document.querySelector("#save-scenario-button");
const progressBar = document.querySelector("#progress-bar");
const playbackTime = document.querySelector("#playback-time");
const stageTime = document.querySelector("#stage-time");
const emptyState = document.querySelector("#empty-state");
const comparisonTableWrap = document.querySelector("#comparison-table-wrap");
const comparisonTableBody = document.querySelector("#comparison-table-body");
const chartLegend = document.querySelector("#chart-legend");
const scenarioCount = document.querySelector("#scenario-count");
const inputFields = Object.fromEntries(
  Object.keys(INITIAL_VALUES).map((key) => [
    key,
    document.querySelector(`[name="${key}"]`),
  ]),
);

let currentParameters = { ...INITIAL_VALUES };
let savedScenarios = [];
let selectedChart = "height";
let animationProgress = 0;
let animationFrame = null;
let previousFrameTime = null;
let isFormValid = true;
const trajectoryCache = new WeakMap();

function readParameters() {
  const parameters = {};

  for (const [key, input] of Object.entries(inputFields)) {
    const rawValue = input.value.trim();
    const value = Number(rawValue);
    const valid = rawValue !== "" && Number.isFinite(value) && input.validity.valid;

    input.setAttribute("aria-invalid", String(!valid));

    if (!valid) {
      return null;
    }

    parameters[key] = value;
  }

  const trajectory = getTrajectory(parameters);
  if (
    !trajectory.points.every((point) =>
      [
        point.height,
        point.velocity,
        point.acceleration,
        point.horizontalPosition,
        point.horizontalVelocity,
        point.horizontalAcceleration,
      ].every(Number.isFinite),
    )
  ) {
    return null;
  }

  return parameters;
}

function getTrajectory(parameters) {
  const cachedTrajectory = trajectoryCache.get(parameters);
  if (cachedTrajectory) {
    return cachedTrajectory;
  }

  const dragScale =
    (0.5 * AIR_DENSITY * DRAG_COEFFICIENT * parameters.area) / parameters.mass;
  const baseVerticalAcceleration =
    parameters.acceleration + parameters.force / parameters.mass - parameters.gravity;
  const baseHorizontalAcceleration = parameters.horizontalAcceleration;
  const accelerationAt = (horizontalVelocity, velocity) => {
    const speed = Math.hypot(horizontalVelocity, velocity);
    return {
      horizontal:
        baseHorizontalAcceleration - dragScale * speed * horizontalVelocity,
      vertical: baseVerticalAcceleration - dragScale * speed * velocity,
    };
  };
  const getRates = (state) => {
    const acceleration = accelerationAt(
      state.horizontalVelocity,
      state.velocity,
    );
    return {
      horizontalPosition: state.horizontalVelocity,
      height: state.velocity,
      horizontalVelocity: acceleration.horizontal,
      velocity: acceleration.vertical,
    };
  };
  const addRates = (state, rates, scale) => ({
    horizontalPosition:
      state.horizontalPosition + rates.horizontalPosition * scale,
    height: state.height + rates.height * scale,
    horizontalVelocity:
      state.horizontalVelocity + rates.horizontalVelocity * scale,
    velocity: state.velocity + rates.velocity * scale,
  });
  const makePoint = (time, state) => {
    const acceleration = accelerationAt(
      state.horizontalVelocity,
      state.velocity,
    );
    return {
      time,
      ...state,
      acceleration: acceleration.vertical,
      horizontalAcceleration: acceleration.horizontal,
    };
  };
  const points = [
    makePoint(0, {
      horizontalPosition: 0,
      height: parameters.initialHeight,
      horizontalVelocity: parameters.horizontalVelocity,
      velocity: parameters.initialVelocity,
    }),
  ];
  let position = points[0];
  const steps = Math.ceil(MAX_SIMULATION_TIME / INTEGRATION_STEP);

  if (position.height === 0 && position.velocity <= 0 && position.acceleration < 0) {
    points.push({ ...position, time: INTEGRATION_STEP, height: 0 });
    const trajectory = { points, duration: INTEGRATION_STEP };
    trajectoryCache.set(parameters, trajectory);
    return trajectory;
  }

  for (let index = 0; index < steps; index += 1) {
    const dt = INTEGRATION_STEP;
    const k1 = getRates(position);
    const k2 = getRates(addRates(position, k1, dt / 2));
    const k3 = getRates(addRates(position, k2, dt / 2));
    const k4 = getRates(addRates(position, k3, dt));
    const weightedRates = Object.fromEntries(
      Object.keys(k1).map((key) => [
        key,
        (k1[key] + 2 * k2[key] + 2 * k3[key] + k4[key]) / 6,
      ]),
    );
    const nextPosition = makePoint(
      position.time + dt,
      addRates(position, weightedRates, dt),
    );

    if (
      nextPosition.time > 0 &&
      position.height >= 0 &&
      nextPosition.height <= 0 &&
      nextPosition.velocity < 0
    ) {
      const impactFraction =
        position.height / (position.height - nextPosition.height);
      const impactState = {
        horizontalPosition:
          position.horizontalPosition +
          (nextPosition.horizontalPosition - position.horizontalPosition) *
            impactFraction,
        height: 0,
        horizontalVelocity:
          position.horizontalVelocity +
          (nextPosition.horizontalVelocity - position.horizontalVelocity) *
            impactFraction,
        velocity:
          position.velocity +
          (nextPosition.velocity - position.velocity) * impactFraction,
      };
      points.push(
        makePoint(
          position.time + dt * impactFraction,
          impactState,
        ),
      );
      break;
    }

    points.push(nextPosition);
    position = nextPosition;
  }

  const trajectory = { points, duration: points[points.length - 1].time };
  trajectoryCache.set(parameters, trajectory);
  return trajectory;
}

function calculateMotion(parameters, time) {
  const { points } = getTrajectory(parameters);
  const boundedTime = Math.min(Math.max(time, 0), points[points.length - 1].time);
  let low = 0;
  let high = points.length - 1;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (points[middle].time < boundedTime) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  const next = points[low];
  if (low === 0 || next.time === boundedTime) {
    return next;
  }

  const previous = points[low - 1];
  const fraction = (boundedTime - previous.time) / (next.time - previous.time);
  return {
    time: boundedTime,
    horizontalPosition:
      previous.horizontalPosition +
      (next.horizontalPosition - previous.horizontalPosition) * fraction,
    height: previous.height + (next.height - previous.height) * fraction,
    horizontalVelocity:
      previous.horizontalVelocity +
      (next.horizontalVelocity - previous.horizontalVelocity) * fraction,
    velocity: previous.velocity + (next.velocity - previous.velocity) * fraction,
    horizontalAcceleration:
      previous.horizontalAcceleration +
      (next.horizontalAcceleration - previous.horizontalAcceleration) * fraction,
    acceleration:
      previous.acceleration + (next.acceleration - previous.acceleration) * fraction,
  };
}

function getSimulationDuration(parameters) {
  return getTrajectory(parameters).duration;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return "—";
  }

  const roundedValue = Math.abs(value) < 0.0005 ? 0 : value;
  return new Intl.NumberFormat("es-ES", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(roundedValue);
}

function updateResults(parameters) {
  const duration = getSimulationDuration(parameters);
  const result = calculateMotion(parameters, duration);
  const maximumHeight = getTrajectory(parameters).points.reduce(
    (maximum, point) => Math.max(maximum, point.height),
    0,
  );
  document.querySelector("#range-result").textContent = formatNumber(result.horizontalPosition);
  document.querySelector("#maximum-height-result").textContent = formatNumber(maximumHeight);
  document.querySelector("#flight-time-result").textContent = formatNumber(duration);
  document.querySelector("#impact-speed-result").textContent = formatNumber(
    Math.hypot(result.horizontalVelocity, result.velocity),
  );
  playbackTime.innerHTML = `${formatNumber(animationProgress * duration)} <span>/ ${formatNumber(duration)} s</span>`;
  stageTime.textContent = `t = ${formatNumber(animationProgress * duration)} s`;
  progressBar.style.width = `${animationProgress * 100}%`;
}

function getCanvasContext(canvas) {
  const rectangle = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.max(1, rectangle.width);
  const height = Math.max(1, rectangle.height);

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);

  const context = canvas.getContext("2d");
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  return { context, width, height };
}

function getVisibleScenarios() {
  return [...savedScenarios, { name: "Escenario actual", parameters: currentParameters, color: COLORS[0] }];
}

function getMotionBounds(scenarios) {
  let minimumHeight = 0;
  let maximumHeight = 0;
  let minimumX = 0;
  let maximumX = 0;

  for (const { parameters } of scenarios) {
    for (const point of getTrajectory(parameters).points) {
      minimumHeight = Math.min(minimumHeight, point.height);
      maximumHeight = Math.max(maximumHeight, point.height);
      minimumX = Math.min(minimumX, point.horizontalPosition);
      maximumX = Math.max(maximumX, point.horizontalPosition);
    }
  }

  const heightRange = Math.max(maximumHeight - minimumHeight, 1);
  const horizontalRange = Math.max(maximumX - minimumX, 1);
  return {
    minimumHeight: minimumHeight - heightRange * 0.1,
    maximumHeight: maximumHeight + heightRange * 0.1,
    minimumX: minimumX - horizontalRange * 0.1,
    maximumX: maximumX + horizontalRange * 0.1,
  };
}

function drawAnimation() {
  const { context, width, height } = getCanvasContext(animationCanvas);
  const padding = { top: 26, right: 24, bottom: 34, left: 24 };
  const scenarios = getVisibleScenarios();
  const bounds = getMotionBounds(scenarios);
  const heightRange = bounds.maximumHeight - bounds.minimumHeight;
  const horizontalRange = bounds.maximumX - bounds.minimumX;
  const drawingHeight = height - padding.top - padding.bottom;
  const drawingWidth = width - padding.left - padding.right;
  const xForPosition = (value) =>
    padding.left + ((value - bounds.minimumX) / horizontalRange) * drawingWidth;
  const yForHeight = (value) =>
    padding.top + ((bounds.maximumHeight - value) / heightRange) * drawingHeight;
  const groundY = yForHeight(0);

  context.clearRect(0, 0, width, height);
  context.strokeStyle = "#dce3d8";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(padding.left, groundY);
  context.lineTo(width - padding.right, groundY);
  context.stroke();

  if (groundY < height - 31 && groundY > padding.top) {
    context.fillStyle = "#929c8e";
    context.font = "9px system-ui, sans-serif";
    context.fillText("suelo", width - 48, groundY - 6);
  }

  const drawPath = (parameters, color, dash, lineWidth) => {
    const points = getTrajectory(parameters).points;
    const stride = Math.max(1, Math.ceil(points.length / 120));
    context.beginPath();
    context.setLineDash(dash);
    context.strokeStyle = color;
    context.lineWidth = lineWidth;

    for (let index = 0; index < points.length; index += stride) {
      const point = points[index];
      const pointX = xForPosition(point.horizontalPosition);
      const pointY = yForHeight(point.height);
      if (index === 0) {
        context.moveTo(pointX, pointY);
      } else {
        context.lineTo(pointX, pointY);
      }
    }

    const lastPoint = points[points.length - 1];
    if ((points.length - 1) % stride !== 0) {
      context.lineTo(
        xForPosition(lastPoint.horizontalPosition),
        yForHeight(lastPoint.height),
      );
    }
    context.stroke();
  };

  for (const scenario of savedScenarios) {
    drawPath(scenario.parameters, `${scenario.color}90`, [3, 5], 1.4);
  }
  drawPath(currentParameters, "#a8b99a", [3, 5], 1.5);
  context.setLineDash([]);

  const elapsedTime = animationProgress * getSimulationDuration(currentParameters);
  const body = calculateMotion(currentParameters, elapsedTime);
  const bodyX = xForPosition(body.horizontalPosition);
  const bodyY = yForHeight(body.height);
  const bodyRadius = Math.min(17, Math.max(12, width * 0.04));

  context.shadowColor = "rgb(65 89 47 / 19%)";
  context.shadowBlur = 12;
  context.shadowOffsetY = 3;
  context.beginPath();
  context.arc(bodyX, bodyY, bodyRadius, 0, Math.PI * 2);
  context.fillStyle = "#c3f261";
  context.fill();
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
  context.lineWidth = 1;
  context.strokeStyle = "#9dc74d";
  context.stroke();
  context.beginPath();
  context.arc(bodyX - bodyRadius * 0.28, bodyY - bodyRadius * 0.3, bodyRadius * 0.18, 0, Math.PI * 2);
  context.fillStyle = "rgb(255 255 255 / 82%)";
  context.fill();

  context.fillStyle = "#72806d";
  context.font = "10px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText(
    `x ${formatNumber(body.horizontalPosition)} m · h ${formatNumber(body.height)} m`,
    bodyX,
    Math.max(14, bodyY - bodyRadius - 10),
  );
  context.textAlign = "start";
}

function drawChart() {
  const { context, width, height } = getCanvasContext(chartCanvas);
  const margin = { top: 13, right: 16, bottom: 31, left: 47 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const scenarios = getVisibleScenarios();
  const maxDuration = Math.max(...scenarios.map(({ parameters }) => getSimulationDuration(parameters)));
  const sampleCount = 100;
  const allValues = [];

  for (const { parameters } of scenarios) {
    for (let index = 0; index <= sampleCount; index += 1) {
      const time = (getSimulationDuration(parameters) * index) / sampleCount;
      const result = calculateMotion(parameters, time);
      allValues.push(result[selectedChart]);
    }
  }

  let minimum = Math.min(0, ...allValues);
  let maximum = Math.max(0, ...allValues);
  if (minimum === maximum) {
    minimum -= 1;
    maximum += 1;
  }
  const valuePadding = (maximum - minimum) * 0.1;
  minimum -= valuePadding;
  maximum += valuePadding;

  const xForTime = (time) => margin.left + (time / maxDuration) * plotWidth;
  const yForValue = (value) => margin.top + ((maximum - value) / (maximum - minimum)) * plotHeight;

  context.clearRect(0, 0, width, height);
  context.font = "9px system-ui, sans-serif";
  context.textBaseline = "middle";
  context.lineWidth = 1;

  for (let index = 0; index <= 4; index += 1) {
    const value = maximum - ((maximum - minimum) * index) / 4;
    const y = yForValue(value);

    context.strokeStyle = "#edf0eb";
    context.beginPath();
    context.moveTo(margin.left, y);
    context.lineTo(width - margin.right, y);
    context.stroke();

    context.fillStyle = "#929a90";
    context.textAlign = "right";
    context.fillText(formatNumber(value), margin.left - 8, y);
  }

  for (let index = 0; index <= 4; index += 1) {
    const time = (maxDuration * index) / 4;
    const x = xForTime(time);

    context.strokeStyle = "#f0f2ee";
    context.beginPath();
    context.moveTo(x, margin.top);
    context.lineTo(x, height - margin.bottom);
    context.stroke();

    context.fillStyle = "#929a90";
    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillText(formatNumber(time), x, height - margin.bottom + 9);
  }

  context.fillStyle = "#879185";
  context.textAlign = "right";
  context.textBaseline = "bottom";
  context.fillText("t (s)", width - margin.right, height - 2);

  for (const scenario of scenarios) {
    const { parameters, color } = scenario;
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = scenario.name === "Escenario actual" ? 2.4 : 1.8;
    context.lineJoin = "round";
    context.lineCap = "round";

    for (let index = 0; index <= sampleCount; index += 1) {
      const time = (getSimulationDuration(parameters) * index) / sampleCount;
      const result = calculateMotion(parameters, time);
      const value = result[selectedChart];
      const x = xForTime(time);
      const y = yForValue(value);
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }

    context.stroke();
  }
}

function renderLegend() {
  chartLegend.replaceChildren();

  for (const scenario of getVisibleScenarios()) {
    const item = document.createElement("span");
    const line = document.createElement("span");
    const name = document.createElement("span");
    item.className = "legend-item";
    line.className = "legend-line";
    line.style.backgroundColor = scenario.color;
    name.textContent = scenario.name;
    item.append(line, name);
    chartLegend.append(item);
  }
}

function renderComparisonTable() {
  comparisonTableBody.replaceChildren();
  emptyState.hidden = savedScenarios.length > 0;
  comparisonTableWrap.hidden = savedScenarios.length === 0;
  scenarioCount.textContent = `${savedScenarios.length} ${savedScenarios.length === 1 ? "guardado" : "guardados"}`;

  for (const scenario of savedScenarios) {
    const { parameters, name, color, id } = scenario;
    const duration = getSimulationDuration(parameters);
    const result = calculateMotion(parameters, duration);
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    const scenarioName = document.createElement("span");
    const colorDot = document.createElement("span");
    scenarioName.className = "scenario-name";
    colorDot.className = "scenario-color";
    colorDot.style.backgroundColor = color;
    scenarioName.append(colorDot, document.createTextNode(name));
    nameCell.append(scenarioName);

    row.append(nameCell);
    for (const value of [
      `${formatNumber(parameters.mass)} kg`,
      `${formatNumber(duration)} s`,
      `${formatNumber(result.horizontalPosition)} m`,
      `${formatNumber(Math.hypot(result.horizontalVelocity, result.velocity))} m/s`,
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }

    const actionCell = document.createElement("td");
    const removeButton = document.createElement("button");
    removeButton.className = "remove-scenario";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `Eliminar ${name}`);
    removeButton.dataset.scenarioId = id;
    actionCell.append(removeButton);
    row.append(actionCell);
    comparisonTableBody.append(row);
  }
}

function render() {
  updateResults(currentParameters);
  drawAnimation();
  drawChart();
  renderLegend();
  renderComparisonTable();
  saveScenarioButton.disabled = savedScenarios.length >= MAX_SCENARIOS || !isFormValid;
  saveScenarioButton.title =
    savedScenarios.length >= MAX_SCENARIOS
      ? `Puedes guardar hasta ${MAX_SCENARIOS} escenarios.`
      : "Guardar una copia del escenario actual";
}

function renderAnimationFrame() {
  updateResults(currentParameters);
  drawAnimation();
  drawChart();
}

function stopAnimation() {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  previousFrameTime = null;
}

function setPlaybackButton(isPlaying) {
  const icon = playButton.querySelector(".button-icon");
  const label = playButton.querySelector("span:last-child");
  icon.textContent = isPlaying ? "Ⅱ" : "▶";
  label.textContent = isPlaying ? "Pausar" : "Iniciar";
  playButton.setAttribute("aria-label", isPlaying ? "Pausar animación" : "Iniciar animación");
}

function animate(timestamp) {
  if (previousFrameTime === null) {
    previousFrameTime = timestamp;
  }
  const delta = Math.min(timestamp - previousFrameTime, 100);
  previousFrameTime = timestamp;
  animationProgress += delta / 4500;

  if (animationProgress >= 1) {
    animationProgress = 1;
    animationFrame = null;
    previousFrameTime = null;
    setPlaybackButton(false);
    renderAnimationFrame();
    return;
  }

  renderAnimationFrame();
  animationFrame = requestAnimationFrame(animate);
}

form.addEventListener("input", () => {
  const parameters = readParameters();

  if (parameters === null) {
    formMessage.textContent =
      "Revisa los valores: la masa debe ser positiva y el movimiento debe tener un resultado finito.";
    isFormValid = false;
    stopAnimation();
    animationProgress = 0;
    setPlaybackButton(false);
    playButton.disabled = true;
    render();
    return;
  }

  formMessage.textContent = "";
  isFormValid = true;
  playButton.disabled = false;
  currentParameters = parameters;
  stopAnimation();
  animationProgress = 0;
  setPlaybackButton(false);
  render();
});

playButton.addEventListener("click", () => {
  if (!isFormValid) {
    return;
  }

  if (animationFrame !== null) {
    stopAnimation();
    setPlaybackButton(false);
    return;
  }

  if (animationProgress >= 1) {
    animationProgress = 0;
  }

  setPlaybackButton(true);
  animationFrame = requestAnimationFrame(animate);
});

resetButton.addEventListener("click", () => {
  stopAnimation();
  animationProgress = 0;
  setPlaybackButton(false);
  render();
});

saveScenarioButton.addEventListener("click", () => {
  if (savedScenarios.length >= MAX_SCENARIOS || !isFormValid) {
    return;
  }

  const id = globalThis.crypto?.randomUUID?.() ?? `scenario-${Date.now()}`;
  savedScenarios.push({
    id,
    name: `Escenario ${savedScenarios.length + 1}`,
    parameters: { ...currentParameters },
    color: COLORS[savedScenarios.length + 1],
  });
  render();
});

comparisonTableBody.addEventListener("click", (event) => {
  const button = event.target.closest("[data-scenario-id]");
  if (!button) {
    return;
  }

  savedScenarios = savedScenarios.filter((scenario) => scenario.id !== button.dataset.scenarioId);
  savedScenarios.forEach((scenario, index) => {
    scenario.name = `Escenario ${index + 1}`;
    scenario.color = COLORS[index + 1];
  });
  render();
});

document.querySelector(".segmented-control").addEventListener("click", (event) => {
  const button = event.target.closest("[data-chart]");
  if (!button || button.dataset.chart === selectedChart) {
    return;
  }

  selectedChart = button.dataset.chart;
  const chartOption = CHART_OPTIONS[selectedChart];
  for (const segment of document.querySelectorAll(".segment-button")) {
    const isActive = segment === button;
    segment.classList.toggle("is-active", isActive);
    segment.setAttribute("aria-pressed", String(isActive));
  }

  document.querySelector("#chart-title").textContent = chartOption.title;
  document.querySelector("#chart-unit").textContent = chartOption.unit;
  drawChart();
});

window.addEventListener("resize", () => {
  render();
});

render();
