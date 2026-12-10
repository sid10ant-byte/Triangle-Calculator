const form = document.querySelector("#triangle-form");
const errorMessage = document.querySelector("#form-error");
const resultValue = document.querySelector("#area-value");
const resultCaption = document.querySelector("#result-caption");
const historyList = document.querySelector("#history-list");
const clearButton = document.querySelector("#clear-history");
const drawing = document.querySelector("#triangle-drawing");
const exampleCoordinates = { a: { x: 2, y: 3 }, b: { x: 8, y: 3 }, c: { x: 5, y: 7 } };

function formatNumber(value) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(value);
}

function readCoordinates() {
  const values = new FormData(form);
  return {
    a: { x: Number(values.get("ax")), y: Number(values.get("ay")) },
    b: { x: Number(values.get("bx")), y: Number(values.get("by")) },
    c: { x: Number(values.get("cx")), y: Number(values.get("cy")) },
  };
}

function drawTriangle(coordinates) {
  const points = [coordinates.a, coordinates.b, coordinates.c];
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const rangeX = Math.max(...xs) - Math.min(...xs);
  const rangeY = Math.max(...ys) - Math.min(...ys);
  const usableWidth = 278;
  const usableHeight = 154;
  const scale = Math.min(
    usableWidth / (rangeX || 1),
    usableHeight / (rangeY || 1),
  );
  const width = rangeX * scale || 0;
  const height = rangeY * scale || 0;
  const offsetX = (360 - width) / 2;
  const offsetY = (230 - height) / 2;
  const screenPoints = points.map((point) => ({
    x: offsetX + (point.x - Math.min(...xs)) * scale,
    y: 115 + height / 2 - (point.y - Math.min(...ys)) * scale,
  }));
  const polygonPoints = screenPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const labels = ["A", "B", "C"];
  drawing.replaceChildren();

  const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  polygon.setAttribute("points", polygonPoints);
  polygon.setAttribute("fill", "rgba(102, 153, 111, .14)");
  polygon.setAttribute("stroke", "#578465");
  polygon.setAttribute("stroke-width", "2");
  polygon.setAttribute("stroke-linejoin", "round");
  drawing.append(polygon);

  screenPoints.forEach((point, index) => {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", String(point.x));
    circle.setAttribute("cy", String(point.y));
    circle.setAttribute("r", "4");
    circle.setAttribute("fill", "#d78a6b");
    drawing.append(circle);

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(point.x + 8));
    label.setAttribute("y", String(point.y - 8));
    label.setAttribute("fill", "#36483b");
    label.setAttribute("font-size", "11");
    label.setAttribute("font-family", "DM Sans, sans-serif");
    label.setAttribute("font-weight", "700");
    label.textContent = labels[index];
    drawing.append(label);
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

  calculations.slice(0, 6).forEach((item) => {
    const row = document.createElement("div");
    row.className = "history-item";
    const points = document.createElement("span");
    points.className = "history-points";
    points.textContent = `A (${formatNumber(item.ax)}, ${formatNumber(item.ay)}) · B (${formatNumber(item.bx)}, ${formatNumber(item.by)}) · C (${formatNumber(item.cx)}, ${formatNumber(item.cy)})`;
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

async function loadHistory() {
  const response = await fetch("/api/calculations");
  if (!response.ok) throw new Error("Could not load saved measurements.");
  const payload = await response.json();
  renderHistory(payload.calculations);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  submitButton.querySelector("span").textContent = "Calculating…";

  try {
    const coordinates = readCoordinates();
    const response = await fetch("/api/calculations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(coordinates),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not calculate this triangle.");

    const area = payload.calculation.area;
    resultValue.textContent = formatNumber(area);
    resultCaption.textContent = area === 0
      ? "These points lie on the same line, so the triangle has no area."
      : "Area calculated from your three corner coordinates.";
    drawTriangle(coordinates);
    try {
      await loadHistory();
    } catch {
      errorMessage.textContent = "Area calculated, but saved history could not be refreshed.";
      errorMessage.hidden = false;
    }
  } catch (error) {
    errorMessage.textContent = error.message || "Could not reach the calculator. Please try again.";
    errorMessage.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Calculate area";
  }
});

document.querySelector("#example-button").addEventListener("click", () => {
  for (const [point, coordinates] of Object.entries(exampleCoordinates)) {
    form.elements[`${point}x`].value = coordinates.x;
    form.elements[`${point}y`].value = coordinates.y;
  }
  errorMessage.hidden = true;
});

form.addEventListener("input", () => {
  errorMessage.hidden = true;
  resultValue.textContent = "—";
  resultCaption.textContent = "Enter three points and calculate to see your result.";
  if ([...form.querySelectorAll('input[type="number"]')].some((input) => input.value === "")) {
    drawing.replaceChildren();
    return;
  }
  const coordinates = readCoordinates();
  if (Object.values(coordinates).every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) {
    drawTriangle(coordinates);
  }
});

clearButton.addEventListener("click", async () => {
  clearButton.disabled = true;
  try {
    const response = await fetch("/api/calculations", { method: "DELETE" });
    if (!response.ok) throw new Error("Could not clear saved measurements.");
    await loadHistory();
  } catch (error) {
    errorMessage.textContent = error.message || "Could not clear saved measurements.";
    errorMessage.hidden = false;
  } finally {
    clearButton.disabled = false;
  }
});

loadHistory().catch((error) => {
  errorMessage.textContent = error.message || "Could not load saved measurements.";
  errorMessage.hidden = false;
});

drawTriangle(exampleCoordinates);
