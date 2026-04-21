const CAPACITY = 4;
const COLORS = [
  "#e65f46",
  "#ed9a3b",
  "#f0d04a",
  "#53b86d",
  "#3f8ed7",
  "#7f6ad9",
  "#d75ea0",
  "#45b7b8",
];

const boardEl = document.getElementById("board");
const movesEl = document.getElementById("moves");
const levelEl = document.getElementById("level");
const statusEl = document.getElementById("status");
const undoBtn = document.getElementById("undoBtn");
const restartBtn = document.getElementById("restartBtn");
const nextBtn = document.getElementById("nextBtn");

let level = 1;
let tubes = [];
let selected = -1;
let moves = 0;
let history = [];
let seedLayout = [];

function deepCopy(layout) {
  return layout.map((tube) => [...tube]);
}

function buildSolvedLayout(colorCount, emptyCount) {
  const result = [];
  for (let i = 0; i < colorCount; i += 1) {
    result.push(Array(CAPACITY).fill(i));
  }
  for (let i = 0; i < emptyCount; i += 1) {
    result.push([]);
  }
  return result;
}

function getTopInfo(tube) {
  if (!tube.length) return null;
  const color = tube[tube.length - 1];
  let count = 1;
  for (let i = tube.length - 2; i >= 0 && tube[i] === color; i -= 1) count += 1;
  return { color, count };
}

function canPour(from, to) {
  const source = tubes[from];
  const target = tubes[to];
  if (!source.length || from === to || target.length >= CAPACITY) return false;
  const top = getTopInfo(source);
  const targetTop = getTopInfo(target);
  if (targetTop && targetTop.color !== top.color) return false;
  return true;
}

function pour(from, to, record = true) {
  if (!canPour(from, to)) return false;
  const source = tubes[from];
  const target = tubes[to];
  const top = getTopInfo(source);
  const space = CAPACITY - target.length;
  const amount = Math.min(top.count, space);

  for (let i = 0; i < amount; i += 1) {
    target.push(source.pop());
  }

  if (record) history.push({ from, to, amount });
  moves += 1;
  return true;
}

function undo() {
  if (!history.length) return;
  const last = history.pop();
  for (let i = 0; i < last.amount; i += 1) {
    tubes[last.from].push(tubes[last.to].pop());
  }
  moves = Math.max(0, moves - 1);
  selected = -1;
  render();
}

function isSolved() {
  return tubes.every((tube) => {
    if (!tube.length) return true;
    if (tube.length !== CAPACITY) return false;
    return tube.every((c) => c === tube[0]);
  });
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function shuffleFromSolved(colorCount, emptyCount, scrambleSteps) {
  tubes = buildSolvedLayout(colorCount, emptyCount);

  for (let step = 0; step < scrambleSteps; step += 1) {
    const candidates = [];
    for (let i = 0; i < tubes.length; i += 1) {
      for (let j = 0; j < tubes.length; j += 1) {
        if (i === j) continue;
        const src = tubes[i];
        const dst = tubes[j];
        if (!src.length || dst.length >= CAPACITY) continue;
        const sTop = getTopInfo(src);
        const dTop = getTopInfo(dst);
        if (!dTop || dTop.color === sTop.color) candidates.push([i, j]);
      }
    }
    if (!candidates.length) break;
    const [from, to] = candidates[randomInt(candidates.length)];
    const srcTop = getTopInfo(tubes[from]);
    const space = CAPACITY - tubes[to].length;
    const amount = Math.max(1, Math.min(srcTop.count, space));
    for (let k = 0; k < amount; k += 1) tubes[to].push(tubes[from].pop());
  }

  if (isSolved()) {
    const nonEmpty = tubes.map((t, i) => [t, i]).filter(([t]) => t.length);
    const empties = tubes.map((t, i) => [t, i]).filter(([t]) => !t.length);
    if (nonEmpty.length && empties.length) {
      const from = nonEmpty[randomInt(nonEmpty.length)][1];
      const to = empties[0][1];
      tubes[to].push(tubes[from].pop());
    }
  }

  return deepCopy(tubes);
}

function newLevel(nextLevel = level) {
  level = nextLevel;
  const colorCount = Math.min(4 + Math.floor(level / 2), 8);
  const emptyCount = level < 4 ? 2 : 3;
  const scramble = 30 + level * 10;

  seedLayout = shuffleFromSolved(colorCount, emptyCount, scramble);
  tubes = deepCopy(seedLayout);
  moves = 0;
  history = [];
  selected = -1;
  render();
}

function restartLevel() {
  tubes = deepCopy(seedLayout);
  moves = 0;
  history = [];
  selected = -1;
  render();
}

function handleTubeClick(index) {
  if (isSolved()) return;

  if (selected === -1) {
    if (!tubes[index].length) return;
    selected = index;
    render();
    return;
  }

  if (selected === index) {
    selected = -1;
    render();
    return;
  }

  if (!pour(selected, index, true)) {
    if (tubes[index].length) selected = index;
  } else {
    selected = -1;
  }

  render();
}

function render() {
  levelEl.textContent = level;
  movesEl.textContent = moves;

  if (isSolved()) {
    statusEl.textContent = "通关，可点下一关";
    statusEl.style.color = "#1f7a55";
  } else {
    statusEl.textContent = selected === -1 ? "进行中" : "已选中来源试管";
    statusEl.style.color = "#b6502f";
  }

  boardEl.innerHTML = "";
  tubes.forEach((tube, index) => {
    const tubeEl = document.createElement("button");
    tubeEl.type = "button";
    tubeEl.className = `tube${selected === index ? " selected" : ""}`;
    tubeEl.setAttribute("aria-label", `试管 ${index + 1}`);

    for (let i = 0; i < CAPACITY; i += 1) {
      const layer = document.createElement("div");
      layer.className = "layer";
      const colorIndex = tube[i];
      layer.style.background = colorIndex === undefined ? "transparent" : COLORS[colorIndex % COLORS.length];
      tubeEl.appendChild(layer);
    }

    tubeEl.addEventListener("click", () => handleTubeClick(index));
    boardEl.appendChild(tubeEl);
  });
}

undoBtn.addEventListener("click", undo);
restartBtn.addEventListener("click", restartLevel);
nextBtn.addEventListener("click", () => newLevel(level + 1));

newLevel(1);
