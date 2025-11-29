// ---------- CANVAS ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// ---------- UI SETTINGS ----------
const settingsPanel = document.getElementById("settingsPanel");
const difficultySelect = document.getElementById("difficulty");
const bulletColorPicker = document.getElementById("bulletColor");
const zombieColorPicker = document.getElementById("zombieColor");
const outlineToggle = document.getElementById("outlineToggle");

// close settings button
document.getElementById("closeSettings").onclick = () => {
  settingsPanel.classList.add("hidden");
  if (gameState === "settings") gameState = "playing";
};

// ---------- GAME STATE ----------
let gameState = "start"; // start, playing, paused, settings, gameover
let score = 0;
let level = 1;
let zombiesToSpawn = 5;
let zombiesLeft = zombiesToSpawn;
let weaponLevel = 1;

// ---------- AMMO ----------
const maxAmmo = 40;
let ammo = maxAmmo;

// ---------- SETTINGS ----------
let bulletColor = "#ffff00";
let zombieBaseColor = "#0fff0f";
let outlineEnabled = true;

function getDifficultyMultiplier() {
  if (difficultySelect.value === "normal") return 1;
  if (difficultySelect.value === "hard") return 1.5;
  return 2.2; // insane
}

// ---------- PLAYER ----------
const player = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  radius: 20,
  baseSpeed: 250,
  hp: 100,
  maxHP: 100,
  displayHP: 100 // smooth HP bar
};

// ---------- DASH ----------
const dash = {
  active: false,
  timer: 0,
  cooldown: 0,
  duration: 0.25,
  cooldownTime: 1.0,
  multiplier: 3,
  invulnerable: false
};

// ---------- ENTITIES ----------
let bullets = [];
let zombies = [];
let explosions = [];

// ---------- SOUND EFFECTS ----------
const sounds = {
  shoot: new Audio("shoot.mp3"),
  empty: new Audio("empty.mp3"),
  zombieDie: new Audio("zombie_die.mp3"),
  hit: new Audio("hit.mp3"),
  bg: new Audio("bg.mp3")
};

sounds.bg.loop = true;
sounds.bg.volume = 0.4;

function playSound(name) {
  const base = sounds[name];
  if (!base) return;
  const s = base.cloneNode();
  s.volume = base.volume;
  s.play().catch(() => {});
}

// ---------- INPUT ----------
const keys = {};
const mouse = { x: canvas.width / 2, y: canvas.height / 2 };

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  keys[key] = true;

  // Start / restart
  if (key === "enter") {
    if (gameState === "start") startGame();
    else if (gameState === "gameover") resetGame();
  }

  // Pause
  if (key === "p") {
    if (gameState === "playing") gameState = "paused";
    else if (gameState === "paused") gameState = "playing";
  }

  // Settings (ESC)
  if (key === "escape") {
    const hidden = settingsPanel.classList.contains("hidden");
    if (hidden && gameState === "playing") {
      settingsPanel.classList.remove("hidden");
      gameState = "settings";
    } else if (!hidden) {
      settingsPanel.classList.add("hidden");
      gameState = "playing";
    }
  }

  // Dash
  if (key === " " && gameState === "playing") tryDash();
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener("click", () => {
  if (gameState === "start") startGame();
  else if (gameState === "playing") shoot();
  else if (gameState === "gameover") resetGame();
});

// ---------- RESET ----------
function resetGame() {
  player.x = canvas.width / 2;
  player.y = canvas.height / 2;
  player.hp = 100;
  player.displayHP = 100;

  bullets = [];
  zombies = [];
  explosions = [];

  score = 0;
  level = 1;
  zombiesToSpawn = 5;
  zombiesLeft = zombiesToSpawn;
  weaponLevel = 1;

  ammo = maxAmmo;

  dash.active = false;
  dash.cooldown = 0;
  dash.timer = 0;
  dash.invulnerable = false;

  bulletColor = bulletColorPicker.value;
  zombieBaseColor = zombieColorPicker.value;
  outlineEnabled = outlineToggle.checked;

  sounds.bg.pause();
  sounds.bg.currentTime = 0;

  gameState = "start";
}

// ---------- START GAME ----------
function startGame() {
  gameState = "playing";
  startLevel();

  // start bg music on first interaction
  sounds.bg.play().catch(() => {});
}

// ---------- LEVEL ----------
function startLevel() {
  zombiesLeft = zombiesToSpawn;
  zombies = [];
  for (let i = 0; i < zombiesToSpawn; i++) spawnZombie();
}

// ---------- SPAWN ZOMBIES ----------
function spawnZombie() {
  const edge = Math.floor(Math.random() * 4);
  let x, y;

  if (edge === 0) { x = Math.random() * canvas.width; y = -20; }
  else if (edge === 1) { x = canvas.width + 20; y = Math.random() * canvas.height; }
  else if (edge === 2) { x = Math.random() * canvas.width; y = canvas.height + 20; }
  else { x = -20; y = Math.random() * canvas.height; }

  const diff = getDifficultyMultiplier();

  let type, radius, speed, hp;
  const r = Math.random();

  if (r < 0.4) {
    type = "normal";
    radius = 20;
    speed = (70 + level * 10) * diff;
    hp = (1 + Math.floor(level / 2)) * diff;
  } else if (r < 0.7) {
    type = "fast";
    radius = 14;
    speed = (120 + level * 15) * diff;
    hp = (1 + Math.floor(level / 3)) * diff;
  } else {
    type = "tank";
    radius = 26;
    speed = (45 + level * 8) * diff;
    hp = (2 + Math.floor(level / 2)) * diff;
  }

  zombies.push({ x, y, radius, speed, hp, type, color: zombieBaseColor });
}

// ---------- SHOOT (with ammo) ----------
function shoot() {
  if (ammo <= 0) {
    playSound("empty");
    return;
  }

  const dx = mouse.x - player.x;
  const dy = mouse.y - player.y;
  const angle = Math.atan2(dy, dx);

  const baseSpeed = 500 + (weaponLevel - 1) * 80;

  let offsets = [0];
  if (weaponLevel === 2) offsets = [-0.12, 0.12];
  if (weaponLevel === 3) offsets = [-0.2, -0.07, 0.07, 0.2];

  const requiredAmmo = offsets.length;
  if (ammo < requiredAmmo) {
    playSound("empty");
    return;
  }

  offsets.forEach((off) => {
    const a = angle + off;
    bullets.push({
      x: player.x,
      y: player.y,
      radius: 4,
      vx: Math.cos(a) * baseSpeed,
      vy: Math.sin(a) * baseSpeed
    });
  });

  ammo -= requiredAmmo;
  playSound("shoot");
}

// ---------- DASH ----------
function tryDash() {
  if (dash.cooldown > 0 || dash.active) return;
  dash.active = true;
  dash.timer = dash.duration;
  dash.cooldown = dash.cooldownTime;
  dash.invulnerable = true;
}

// ---------- EXPLOSIONS ----------
function createExplosion(x, y, color = "orange") {
  explosions.push({
    x,
    y,
    radius: 5,
    maxRadius: 35,
    alpha: 1,
    color
  });
}

function updateExplosions(dt) {
  explosions.forEach((ex) => {
    ex.radius += 100 * dt;
    ex.alpha -= 1.5 * dt;
  });
  explosions = explosions.filter((ex) => ex.alpha > 0);
}

// ---------- UPDATE ----------
function update(dt) {
  bulletColor = bulletColorPicker.value;
  zombieBaseColor = zombieColorPicker.value;
  outlineEnabled = outlineToggle.checked;

  movePlayer(dt);
  updateDash(dt);
  updateBullets(dt);
  updateZombies(dt);
  handleCollisions();
  updateHealthBar(dt);
  updateExplosions(dt);
}

// Movement
function movePlayer(dt) {
  let mx = 0, my = 0;

  if (keys["w"] || keys["arrowup"]) my--;
  if (keys["s"] || keys["arrowdown"]) my++;
  if (keys["a"] || keys["arrowleft"]) mx--;
  if (keys["d"] || keys["arrowright"]) mx++;

  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
  }

  let speed = player.baseSpeed;
  if (dash.active) speed *= dash.multiplier;

  player.x += mx * speed * dt;
  player.y += my * speed * dt;

  player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y));
}

// Dash update
function updateDash(dt) {
  if (dash.cooldown > 0) dash.cooldown -= dt;
  if (dash.active) {
    dash.timer -= dt;
    if (dash.timer <= 0) {
      dash.active = false;
      dash.invulnerable = false;
    }
  }
}

// Bullets
function updateBullets(dt) {
  bullets.forEach((b) => {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  });

  bullets = bullets.filter(
    (b) =>
      b.x >= -20 &&
      b.x <= canvas.width + 20 &&
      b.y >= -20 &&
      b.y <= canvas.height + 20
  );
}

// Zombies
function updateZombies(dt) {
  zombies.forEach((z) => {
    const dx = player.x - z.x;
    const dy = player.y - z.y;
    const dist = Math.hypot(dx, dy) || 1;
    z.x += (dx / dist) * z.speed * dt;
    z.y += (dy / dist) * z.speed * dt;
  });
}

// ---------- COLLISIONS ----------
function handleCollisions() {
  // bullets vs zombies
  for (let i = bullets.length - 1; i >= 0; i--) {
    for (let j = zombies.length - 1; j >= 0; j--) {
      const b = bullets[i];
      const z = zombies[j];
      const dist = Math.hypot(b.x - z.x, b.y - z.y);

      if (dist < b.radius + z.radius) {
        bullets.splice(i, 1);
        z.hp--;

        if (z.hp <= 0) {
          createExplosion(z.x, z.y, z.color);
          playSound("zombieDie");
          zombies.splice(j, 1);
          score += 10;
          zombiesLeft--;

          updateWeaponLevel();

          if (zombiesLeft <= 0) {
            level++;
            zombiesToSpawn += 2;
            ammo = maxAmmo; // reload between waves (optional)
            startLevel();
          }
        }
        break;
      }
    }
  }

  // zombies vs player
  zombies.forEach((z) => {
    const dist = Math.hypot(player.x - z.x, player.y - z.y);
    if (dist < player.radius + z.radius) {
      if (!dash.invulnerable) {
        player.hp -= 10;
        createExplosion(player.x, player.y, "#ff0000");
        playSound("hit");
      }
    }
  });

  if (player.hp <= 0 && gameState === "playing") {
    gameState = "gameover";
    sounds.bg.pause();
  }
}

// Smooth health animation
function updateHealthBar(dt) {
  const speed = 200;
  if (player.displayHP > player.hp) {
    player.displayHP -= speed * dt;
    if (player.displayHP < player.hp) player.displayHP = player.hp;
  } else if (player.displayHP < player.hp) {
    player.displayHP += speed * dt;
    if (player.displayHP > player.hp) player.displayHP = player.hp;
  }
}

// Weapon upgrades by score
function updateWeaponLevel() {
  if (score >= 150) weaponLevel = 3;
  else if (score >= 50) weaponLevel = 2;
  else weaponLevel = 1;
}

// ---------- DRAW ----------
function drawPlayer() {
  ctx.fillStyle = dash.active ? "#00ffff" : "#00eaff";
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fill();

  if (outlineEnabled) {
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawBullets() {
  ctx.fillStyle = bulletColor;
  bullets.forEach((b) => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawZombies() {
  zombies.forEach((z) => {
    ctx.fillStyle = zombieBaseColor;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.fill();

    if (outlineEnabled) {
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });
}

function drawExplosions() {
  explosions.forEach((ex) => {
    ctx.save();
    ctx.globalAlpha = ex.alpha;
    ctx.strokeStyle = ex.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ex.x, ex.y, ex.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
}

function drawHealthBar() {
  ctx.fillStyle = "red";
  ctx.fillRect(20, 20, 200, 15);

  ctx.fillStyle = "lime";
  const width = (player.displayHP / player.maxHP) * 200;
  ctx.fillRect(20, 20, width, 15);

  ctx.strokeStyle = "white";
  ctx.strokeRect(20, 20, 200, 15);
}

function drawHUD() {
  ctx.fillStyle = "white";
  ctx.textAlign = "left";
  ctx.font = "18px Arial";
  ctx.fillText("Score: " + score, 20, 65);
  ctx.fillText("Level: " + level, 20, 90);

  ctx.fillText(
    dash.cooldown <= 0 ? "Dash: READY" : "Dash CD: " + dash.cooldown.toFixed(1),
    20,
    115
  );

  // Ammo
  ctx.fillStyle = ammo > 0 ? "white" : "red";
  ctx.fillText("Ammo: " + ammo + " / " + maxAmmo, 20, 140);
}

// Start screen
function drawStartScreen() {
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.font = "40px Arial";
  ctx.fillText("Zombie Shooter", canvas.width / 2, canvas.height / 2 - 40);

  ctx.font = "20px Arial";
  ctx.fillText("Click or Press Enter to Start", canvas.width / 2, canvas.height / 2 + 5);

  ctx.font = "15px Arial";
  ctx.fillText("Press ESC for Settings", canvas.width / 2, canvas.height / 2 + 40);
}

// Pause screen
function drawPausedScreen() {
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "white";
  ctx.font = "28px Arial";
  ctx.textAlign = "center";
  ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2);
}

// Game over screen
function drawGameOverScreen() {
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.font = "40px Arial";
  ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 20);

  ctx.font = "20px Arial";
  ctx.fillText("Final Score: " + score, canvas.width / 2, canvas.height / 2 + 20);

  ctx.font = "16px Arial";
  ctx.fillText("Click or Press Enter to Restart", canvas.width / 2, canvas.height / 2 + 60);
}

// ---------- RENDER ----------
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawPlayer();
  drawBullets();
  drawZombies();
  drawExplosions();
  drawHealthBar();
  drawHUD();

  if (gameState === "start") drawStartScreen();
  if (gameState === "paused") drawPausedScreen();
  if (gameState === "gameover") drawGameOverScreen();
}

// ---------- GAME LOOP ----------
let lastTime = 0;

function gameLoop(t) {
  if (!lastTime) lastTime = t;
  const dt = (t - lastTime) / 1000;
  lastTime = t;

  if (gameState === "playing") update(dt);

  render();
  requestAnimationFrame(gameLoop);
}

resetGame();
requestAnimationFrame(gameLoop);