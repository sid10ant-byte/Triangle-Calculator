
const form = document.querySelector("#triangle-form");
const errorMessage = document.querySelector("#form-error");
const resultValue = document.querySelector("#area-value");
const resultCaption = document.querySelector("#result-caption");
const historyList = document.querySelector("#history-list");
const clearButton = document.querySelector("#clear-history");
const drawing = document.querySelector("#triangle-drawing");

const STORAGE_KEY = "triangle-calculator-history";

const exampleCoordinates = {
  a: { x: 2, y: 3 },
  b: { x: 8, y: 3 },
  c: { x: 5, y: 7 }
};

function formatNumber(value) {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 6
  }).format(value);
}

function readCoordinates() {
  const values = new FormData(form);

  return {
    a: { x: Number(values.get("ax")), y: Number(values.get("ay")) },
    b: { x: Number(values.get("bx")), y: Number(values.get("by")) },
    c: { x: Number(values.get("cx")), y: Number(values.get("cy")) }
  };
}

// Calculate area using the determinant formula
function calculateArea(coordinates) {
  const { a, b, c } = coordinates;

  return Math.abs(
    a.x * (b.y - c.y) +
    b.x * (c.y - a.y) +
    c.x * (a.y - b.y)
  ) / 2;
}

// Get saved history from browser storage
function getHistory() {
  try {
    const history = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(history) ? history : [];
  } catch {
    return [];
  }
}

// Save history in browser storage
function saveHistory(calculations) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(calculations));
}

function drawTriangle(coordinates) {
  const points = [coordinates.a, coordinates.b, coordinates.c];
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const rangeX = maxX - minX;
  const rangeY = maxY - minY;

  const usableWidth = 278;
  const usableHeight = 154;

  const scale = Math.min(
    usableWidth / (rangeX || 1),
    usableHeight / (rangeY || 1)
  );

  const width = rangeX * scale;
  const height = rangeY * scale;

  const offsetX = (360 - width) / 2;
  const offsetY = (230 - height) / 2;

  const screenPoints = points.map(point => ({
    x: offsetX + (point.x - minX) * scale,
    y: 115 + height / 2 - (point.y - minY) * scale
  }));

  const polygonPoints = screenPoints
    .map(point => `${point.x},${point.y}`)
    .join(" ");

  drawing.replaceChildren();

  const polygon = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "polygon"
  );

  polygon.setAttribute("points", polygonPoints);
  polygon.setAttribute("fill", "rgba(102, 153, 111, .14)");
  polygon.setAttribute("stroke", "#578465");
  polygon.setAttribute("stroke-width", "2");
  polygon.setAttribute("stroke-linejoin", "round");

  drawing.append(polygon);

  ["A", "B", "C"].forEach((label, index) => {
    const point = screenPoints[index];

    const circle = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle"
    );

    circle.setAttribute("cx", String(point.x));
    circle.setAttribute("cy", String(point.y));
    circle.setAttribute("r", "4");
    circle.setAttribute("fill", "#d78a6b");

    drawing.append(circle);

    const text = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "text"
    );

    text.setAttribute("x", String(point.x + 8));
    text.setAttribute("y", String(point.y - 8));
    text.setAttribute("fill", "#36483b");
    text.setAttribute("font-size", "11");
    text.setAttribute("font-family", "DM Sans, sans-serif");
    text.setAttribute("font-weight", "700");
    text.textContent = label;

    drawing.append(text);
  });
}

function renderHistory(calculations) {
  historyList.replaceChildren();

  clearButton.hidden = calculations.length === 0;

  if (calculations.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-history";
    empty.textContent = "Your saved measurements will show up here.";
    historyList.append(empty);
    return;
  }

  calculations.slice(0, 6).forEach(item => {
    const row = document.createElement("div");
    row.className = "history-item";

    const points = document.createElement("span");
    points.className = "history-points";

    points.textContent =
      `A (${formatNumber(item.ax)}, ${formatNumber(item.ay)}) · ` +
      `B (${formatNumber(item.bx)}, ${formatNumber(item.by)}) · ` +
      `C (${formatNumber(item.cx)}, ${formatNumber(item.cy)})`;

    const area = document.createElement("span");
    area.className = "history-area";
    area.append(document.createTextNode(formatNumber(item.area)));

    const unit = document.createElement("small");
    unit.textContent = " sq units";

    area.append(unit);
    row.append(points, area);
    historyList.append(row);
  });
}

function loadHistory() {
  renderHistory(getHistory());
}

// Calculate and save
form.addEventListener("submit", event => {
  event.preventDefault();

  errorMessage.hidden = true;

  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  submitButton.querySelector("span").textContent = "Calculating…";

  try {
    const coordinates = readCoordinates();

    const values = Object.values(coordinates);

    if (!values.every(point =>
      Number.isFinite(point.x) && Number.isFinite(point.y)
    )) {
      throw new Error("Please enter valid coordinates.");
    }

    const area = calculateArea(coordinates);

    resultValue.textContent = formatNumber(area);

    resultCaption.textContent = area === 0
      ? "These points lie on the same line, so the triangle has no area."
      : "Area calculated from your three corner coordinates.";

    drawTriangle(coordinates);

    const calculation = {
      ax: coordinates.a.x,
      ay: coordinates.a.y,
      bx: coordinates.b.x,
      by: coordinates.b.y,
      cx: coordinates.c.x,
      cy: coordinates.c.y,
      area: area,
      date: new Date().toISOString()
    };

    const history = getHistory();
    history.unshift(calculation);

    saveHistory(history.slice(0, 50));
    loadHistory();

  } catch (error) {
    errorMessage.textContent =
      error.message || "Could not calculate this triangle.";

    errorMessage.hidden = false;

  } finally {
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Calculate area";
  }
});

// Example button
document.querySelector("#example-button").addEventListener("click", () => {
  for (const [point, coordinates] of Object.entries(exampleCoordinates)) {
    form.elements[`${point}x`].value = coordinates.x;
    form.elements[`${point}y`].value = coordinates.y;
  }

  errorMessage.hidden = true;
  drawTriangle(exampleCoordinates);
});

// Live triangle preview
form.addEventListener("input", () => {
  errorMessage.hidden = true;

  resultValue.textContent = "—";
  resultCaption.textContent =
    "Enter three points and calculate to see your result.";

  const inputs = [...form.querySelectorAll('input[type="number"]')];

  if (inputs.some(input => input.value.trim() === "")) {
    drawing.replaceChildren();
    return;
  }

  const coordinates = readCoordinates();

  if (Object.values(coordinates).every(point =>
    Number.isFinite(point.x) && Number.isFinite(point.y)
  )) {
    drawTriangle(coordinates);
  }
});

// Clear history
clearButton.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  loadHistory();
});

// Initial page loading
loadHistory();
drawTriangle(exampleCoordinates);
