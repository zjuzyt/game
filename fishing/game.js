const canvas = document.getElementById("lake");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const caughtEl = document.getElementById("caught");
const statusEl = document.getElementById("status");
const progressBar = document.getElementById("progressBar");
const tensionBar = document.getElementById("tensionBar");
const reelBtn = document.getElementById("reelBtn");
const resetBtn = document.getElementById("resetBtn");
const logEl = document.getElementById("log");

const fishPool = [
  { name: "白鲢", score: 10, speed: 40, color: "#f2f6f9", size: 22 },
  { name: "鲈鱼", score: 18, speed: 55, color: "#94bf67", size: 26 },
  { name: "红尾", score: 26, speed: 70, color: "#e98a63", size: 24 },
  { name: "青鳞", score: 35, speed: 80, color: "#5ca4dd", size: 28 },
  { name: "金背", score: 50, speed: 95, color: "#f2c45a", size: 30 },
];

let state;
let animationId = 0;
let lastTime = 0;
let isReeling = false;

function initState() {
  return {
    score: 0,
    caught: 0,
    phase: "idle", // idle | waiting | bite | pulling | caught | escaped
    bobber: { x: 220, y: 220, inWater: false },
    fishList: Array.from({ length: 8 }, () => spawnFish()),
    waitTimer: 0,
    fishOnHook: null,
    pullProgress: 0,
    tension: 0,
    tensionDrift: 0,
    log: [],
    ripple: 0,
  };
}

function spawnFish() {
  const base = fishPool[Math.floor(Math.random() * fishPool.length)];
  const dir = Math.random() > 0.5 ? 1 : -1;
  const margin = 40;
  return {
    ...base,
    x: dir === 1 ? -margin : canvas.width + margin,
    y: 170 + Math.random() * 220,
    vx: dir * (base.speed + Math.random() * 20),
    wobble: Math.random() * Math.PI * 2,
  };
}

function resetGame() {
  state = initState();
  isReeling = false;
  reelBtn.classList.remove("reeling");
  statusEl.textContent = "待抛竿";
  updateHud();
  lastTime = performance.now();
  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(loop);
}

function updateHud() {
  scoreEl.textContent = state.score;
  caughtEl.textContent = state.caught;
  progressBar.style.width = `${state.pullProgress.toFixed(1)}%`;
  tensionBar.style.width = `${state.tension.toFixed(1)}%`;
}

function setPhase(phase, text) {
  state.phase = phase;
  statusEl.textContent = text;
}

function castAt(x, y) {
  if (!["idle", "caught", "escaped"].includes(state.phase)) return;
  state.bobber.x = clamp(x, 40, canvas.width - 40);
  state.bobber.y = clamp(y, 120, canvas.height - 36);
  state.bobber.inWater = true;
  state.waitTimer = 1.3 + Math.random() * 2.5;
  state.ripple = 1;
  state.fishOnHook = null;
  state.pullProgress = 0;
  state.tension = 0;
  setPhase("waiting", "已抛竿，等待咬钩");
  updateHud();
}

function tryBite() {
  const candidates = state.fishList.filter((fish) => Math.hypot(fish.x - state.bobber.x, fish.y - state.bobber.y) < 85);
  const fish = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : state.fishList[Math.floor(Math.random() * state.fishList.length)];
  state.fishOnHook = { ...fish };
  state.pullProgress = 8;
  state.tension = 18;
  state.tensionDrift = 36 + Math.random() * 42;
  setPhase("bite", `${fish.name} 咬钩！按住收线`);
  setTimeout(() => {
    if (state.phase === "bite") setPhase("pulling", "拉扯中：控制张力，持续收线");
  }, 350);
}

function completeCatch() {
  const fish = state.fishOnHook;
  state.score += fish.score;
  state.caught += 1;
  state.log.unshift(`${fish.name} +${fish.score} 分`);
  state.log = state.log.slice(0, 8);
  renderLog();
  setPhase("caught", `成功钓到 ${fish.name}，可再次抛竿`);
  state.bobber.inWater = false;
  state.fishOnHook = null;
  state.pullProgress = 0;
  state.tension = 0;
  updateHud();
}

function escapeFish(reason) {
  setPhase("escaped", reason);
  state.bobber.inWater = false;
  state.fishOnHook = null;
  state.pullProgress = 0;
  state.tension = 0;
  updateHud();
}

function renderLog() {
  logEl.innerHTML = "";
  state.log.forEach((line) => {
    const li = document.createElement("li");
    li.textContent = line;
    logEl.appendChild(li);
  });
}

function loop(ts) {
  const dt = Math.min((ts - lastTime) / 1000, 0.033);
  lastTime = ts;

  update(dt);
  draw();
  animationId = requestAnimationFrame(loop);
}

function update(dt) {
  for (let i = 0; i < state.fishList.length; i += 1) {
    const fish = state.fishList[i];
    fish.x += fish.vx * dt;
    fish.wobble += dt * 2;
    fish.y += Math.sin(fish.wobble) * 12 * dt;
    if (fish.x < -80 || fish.x > canvas.width + 80) state.fishList[i] = spawnFish();
  }

  if (state.ripple > 0) state.ripple = Math.max(0, state.ripple - dt * 1.2);

  if (state.phase === "waiting") {
    state.waitTimer -= dt;
    if (state.waitTimer <= 0) tryBite();
  }

  if (state.phase === "bite" || state.phase === "pulling") {
    const pullingBoost = isReeling ? 52 : -13;
    state.pullProgress = clamp(state.pullProgress + pullingBoost * dt, 0, 100);

    const drift = state.tensionDrift + Math.sin(performance.now() * 0.01) * 22;
    const tensionDelta = (isReeling ? drift : -45) * dt;
    state.tension = clamp(state.tension + tensionDelta, 0, 100);

    if (state.pullProgress >= 100) {
      completeCatch();
      return;
    }

    if (state.tension >= 100) {
      escapeFish("线组爆了，鱼跑了。再次抛竿吧");
      return;
    }

    if (!isReeling && state.pullProgress <= 0) {
      escapeFish("收线太慢，鱼脱钩了。再次抛竿吧");
      return;
    }
  }

  updateHud();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const sky = ctx.createLinearGradient(0, 0, 0, 120);
  sky.addColorStop(0, "#e5f4ff");
  sky.addColorStop(1, "#badcf3");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, 120);

  const lake = ctx.createLinearGradient(0, 120, 0, canvas.height);
  lake.addColorStop(0, "#6eb4d0");
  lake.addColorStop(1, "#2f7da5");
  ctx.fillStyle = lake;
  ctx.fillRect(0, 120, canvas.width, canvas.height - 120);

  drawWaves();
  drawFish();
  drawRodAndLine();
  if (state.bobber.inWater) drawBobber();
}

function drawWaves() {
  ctx.strokeStyle = "rgba(255,255,255,.35)";
  for (let y = 145; y < canvas.height; y += 30) {
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 32) {
      const offset = Math.sin((x + performance.now() * 0.06 + y) * 0.02) * 2.5;
      if (x === 0) ctx.moveTo(x, y + offset);
      else ctx.lineTo(x, y + offset);
    }
    ctx.stroke();
  }
}

function drawFish() {
  for (const fish of state.fishList) {
    ctx.save();
    ctx.translate(fish.x, fish.y);
    if (fish.vx > 0) ctx.scale(-1, 1);

    ctx.fillStyle = fish.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, fish.size, fish.size * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-fish.size + 2, 0);
    ctx.lineTo(-fish.size - 12, -8);
    ctx.lineTo(-fish.size - 12, 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#203040";
    ctx.beginPath();
    ctx.arc(fish.size * 0.45, -2, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawRodAndLine() {
  ctx.strokeStyle = "#5a3f2c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(70, 90);
  ctx.lineTo(220, 145);
  ctx.stroke();

  if (state.bobber.inWater) {
    ctx.strokeStyle = "#f8f8f8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(220, 145);
    ctx.lineTo(state.bobber.x, state.bobber.y);
    ctx.stroke();
  }
}

function drawBobber() {
  const { x, y } = state.bobber;

  ctx.fillStyle = "#f9fafc";
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#df6040";
  ctx.beginPath();
  ctx.arc(x, y - 3, 8, Math.PI, Math.PI * 2);
  ctx.fill();

  if (state.ripple > 0 || state.phase === "waiting" || state.phase === "bite" || state.phase === "pulling") {
    const pulse = 12 + Math.sin(performance.now() * 0.02) * 2;
    ctx.strokeStyle = "rgba(255,255,255,.56)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, pulse + state.ripple * 18, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

canvas.addEventListener("pointerdown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  castAt(x, y);
});

reelBtn.addEventListener("pointerdown", () => {
  isReeling = true;
  reelBtn.classList.add("reeling");
});
reelBtn.addEventListener("pointerup", () => {
  isReeling = false;
  reelBtn.classList.remove("reeling");
});
reelBtn.addEventListener("pointerleave", () => {
  isReeling = false;
  reelBtn.classList.remove("reeling");
});
reelBtn.addEventListener("pointercancel", () => {
  isReeling = false;
  reelBtn.classList.remove("reeling");
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    isReeling = true;
    reelBtn.classList.add("reeling");
  }
});
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    isReeling = false;
    reelBtn.classList.remove("reeling");
  }
});

resetBtn.addEventListener("click", resetGame);

resetGame();
