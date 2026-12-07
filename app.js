const COLORS = ["#789a43", "#d27b50", "#5687a3", "#9a72ac", "#c49944", "#567e73"];
const MAX_SCENARIOS = COLORS.length - 1;
const AIR_DENSITY = 1.225;
const DRAG_COEFFICIENT = 0.47;
const INTEGRATION_STEP = 0.01;
const MAX_SIMULATION_TIME = 60;
const INITIAL_VALUES = {
  mass: 2,
  initialVelocity: 12,
  acceleration: 0,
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
let selectedChart = "position";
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
  if (!trajectory.points.every(({ height, velocity, acceleration }) =>
    Number.isFinite(height) && Number.isFinite(velocity) && Number.isFinite(acceleration)
  )) {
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
  const baseAcceleration =
    parameters.acceleration + parameters.force / parameters.mass - parameters.gravity;
  const accelerationAt = (velocity) =>
    baseAcceleration - dragScale * velocity * Math.abs(velocity);
  const points = [
    {
      time: 0,
      height: parameters.initialHeight,
      velocity: parameters.initialVelocity,
      acceleration: accelerationAt(parameters.initialVelocity),
    },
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
    const k1Height = position.velocity;
    const k1Velocity = accelerationAt(position.velocity);
    const k2Height = position.velocity + (k1Velocity * dt) / 2;
    const k2Velocity = accelerationAt(position.velocity + (k1Velocity * dt) / 2);
    const k3Height = position.velocity + (k2Velocity * dt) / 2;
    const k3Velocity = accelerationAt(position.velocity + (k2Velocity * dt) / 2);
    const k4Height = position.velocity + k3Velocity * dt;
    const k4Velocity = accelerationAt(position.velocity + k3Velocity * dt);
    const nextPosition = {
      time: position.time + dt,
      height:
        position.height +
        (dt / 6) * (k1Height + 2 * k2Height + 2 * k3Height + k4Height),
      velocity:
        position.velocity +
        (dt / 6) * (k1Velocity + 2 * k2Velocity + 2 * k3Velocity + k4Velocity),
    };
    nextPosition.acceleration = accelerationAt(nextPosition.velocity);

    if (
      nextPosition.time > 0 &&
      position.height >= 0 &&
      nextPosition.height <= 0 &&
      nextPosition.velocity < 0
    ) {
      const impactFraction =
        position.height / (position.height - nextPosition.height);
      nextPosition.time =
        position.time + (nextPosition.time - position.time) * impactFraction;
      nextPosition.height = 0;
      nextPosition.velocity =
        position.velocity +
        (nextPosition.velocity - position.velocity) * impactFraction;
      nextPosition.acceleration = accelerationAt(nextPosition.velocity);
      points.push(nextPosition);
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
    height: previous.height + (next.height - previous.height) * fraction,
    velocity: previous.velocity + (next.velocity - previous.velocity) * fraction,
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
  document.querySelector("#position-result").textContent = formatNumber(result.height);
  document.querySelector("#velocity-result").textContent = formatNumber(result.velocity);
  document.querySelector("#net-acceleration-result").textContent = formatNumber(result.acceleration);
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

function getHeightBounds(scenarios) {
  let minimum = 0;
  let maximum = 0;

  for (const { parameters } of scenarios) {
    for (const { height } of getTrajectory(parameters).points) {
      minimum = Math.min(minimum, height);
      maximum = Math.max(maximum, height);
    }
  }

  const range = Math.max(maximum - minimum, 1);
  return {
    minimum: minimum - range * 0.1,
    maximum: maximum + range * 0.1,
  };
}

function drawAnimation() {
  const { context, width, height } = getCanvasContext(animationCanvas);
  const padding = { top: 26, bottom: 34 };
  const scenarios = getVisibleScenarios();
  const bounds = getHeightBounds(scenarios);
  const range = bounds.maximum - bounds.minimum;
  const drawingHeight = height - padding.top - padding.bottom;
  const centerX = width * 0.53;
  const yForHeight = (value) => padding.top + ((bounds.maximum - value) / range) * drawingHeight;
  const groundY = yForHeight(0);

  context.clearRect(0, 0, width, height);
  context.strokeStyle = "#dce3d8";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(centerX - 72, groundY);
  context.lineTo(width - 22, groundY);
  context.stroke();

  if (groundY < height - 31 && groundY > padding.top) {
    context.fillStyle = "#929c8e";
    context.font = "9px system-ui, sans-serif";
    context.fillText("0 m", width - 49, groundY - 6);
  }

  for (const scenario of savedScenarios) {
    const { parameters } = scenario;
    context.beginPath();
    context.setLineDash([3, 5]);
    context.strokeStyle = `${scenario.color}70`;
    context.lineWidth = 1.4;

    for (let index = 0; index <= 45; index += 1) {
      const time = (getSimulationDuration(parameters) * index) / 45;
      const pointY = yForHeight(calculateMotion(parameters, time).height);
      if (index === 0) {
        context.moveTo(centerX, pointY);
      } else {
        context.lineTo(centerX, pointY);
      }
    }

    context.stroke();
  }
  context.setLineDash([]);

  const elapsedTime = animationProgress * getSimulationDuration(currentParameters);
  const { height: bodyHeight } = calculateMotion(currentParameters, elapsedTime);
  const bodyY = yForHeight(bodyHeight);
  const bodyRadius = Math.min(17, Math.max(12, width * 0.04));

  context.strokeStyle = "#a8b99a";
  context.lineWidth = 1.5;
  context.setLineDash([4, 5]);
  context.beginPath();
  context.moveTo(centerX, padding.top);
  context.lineTo(centerX, height - padding.bottom);
  context.stroke();
  context.setLineDash([]);

  context.shadowColor = "rgb(65 89 47 / 19%)";
  context.shadowBlur = 12;
  context.shadowOffsetY = 3;
  context.beginPath();
  context.arc(centerX, bodyY, bodyRadius, 0, Math.PI * 2);
  context.fillStyle = "#c3f261";
  context.fill();
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
  context.lineWidth = 1;
  context.strokeStyle = "#9dc74d";
  context.stroke();
  context.beginPath();
  context.arc(centerX - bodyRadius * 0.28, bodyY - bodyRadius * 0.3, bodyRadius * 0.18, 0, Math.PI * 2);
  context.fillStyle = "rgb(255 255 255 / 82%)";
  context.fill();

  context.fillStyle = "#72806d";
  context.font = "10px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText(`${formatNumber(bodyHeight)} m`, centerX, Math.max(14, bodyY - bodyRadius - 10));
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
      allValues.push(selectedChart === "position" ? result.height : result.velocity);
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
      const value = selectedChart === "position" ? result.height : result.velocity;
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
      `${formatNumber(result.acceleration)} m/s²`,
      `${formatNumber(result.height)} m`,
      `${formatNumber(result.velocity)} m/s`,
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
  for (const segment of document.querySelectorAll(".segment-button")) {
    const isActive = segment === button;
    segment.classList.toggle("is-active", isActive);
    segment.setAttribute("aria-pressed", String(isActive));
  }

  document.querySelector("#chart-title").textContent =
    selectedChart === "position" ? "Gráfica de posición" : "Gráfica de velocidad";
  document.querySelector("#chart-unit").textContent = selectedChart === "position" ? "m" : "m/s";
  drawChart();
});

window.addEventListener("resize", () => {
  render();
});

render();
