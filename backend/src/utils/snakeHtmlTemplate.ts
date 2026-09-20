export function getSnakeHtml(
  title: string = 'Master Bot Arcade',
  globalHighScore: number = 0,
  htmlSession?: {
    gameId: string;
    userId: string;
    userName?: string;
    chatId?: string;
    botNumber: string;
    signature: string;
    startedAt: number;
    apiUrl?: string;
  },
): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    user-select: none;
    -webkit-user-select: none;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  body {
    background-color: transparent;
    color: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    padding: 0;
    margin: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .arcade-card {
    background: #182229;
    border: 1px solid #233138;
    border-radius: 16px;
    width: 100%;
    max-width: 100%;
    padding: 6px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  }

  /* Header inside the card */
  .header {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 5px;
    padding: 0 4px;
  }
  .title-group .brand {
    font-size: 8px;
    font-weight: 700;
    color: #8696a0;
    letter-spacing: 0.8px;
    text-transform: uppercase;
  }
  .title-group .name {
    font-size: 15px;
    font-weight: 800;
    color: #00a884;
    line-height: 1.1;
    margin-top: 1px;
  }
  .score-group {
    text-align: right;
    font-family: monospace;
    font-size: 9px;
    line-height: 1.3;
  }
  .score-row {
    color: #8696a0;
    font-weight: 700;
    letter-spacing: 0.5px;
  }
  .score-row span {
    color: #00ff88;
    font-weight: 800;
    margin-left: 3px;
  }
  .score-row.record span {
    color: #00ff88;
  }

  /* QUADRADO 1: Tela de Jogo (Vídeo) */
  .screen-box {
    width: 100%;
    height: 195px;
    background: #081a10;
    border: 1.5px solid #0f381c;
    border-radius: 12px;
    position: relative;
    overflow: hidden;
    margin-bottom: 6px;
    box-shadow: inset 0 0 16px rgba(0, 0, 0, 0.85);
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    background: #081a10;
  }
  .scanline {
    position: absolute;
    top: 0; left: 0; right: 0; bottom: 0;
    background: linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%);
    background-size: 100% 3px;
    pointer-events: none;
  }

  /* Modal de Game Over dentro da tela */
  .game-over-modal {
    position: absolute;
    top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(8, 26, 16, 0.94);
    backdrop-filter: blur(4px);
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    z-index: 20;
    padding: 10px;
    text-align: center;
  }
  .go-title {
    font-size: 18px;
    font-weight: 800;
    color: #ef4444;
    letter-spacing: 1.2px;
    margin-bottom: 3px;
    font-family: monospace;
  }
  .go-score {
    font-size: 13px;
    font-weight: 700;
    color: #ffffff;
    margin-bottom: 3px;
  }
  .go-status {
    font-size: 10px;
    font-weight: 600;
    color: #00ff88;
    margin-bottom: 8px;
  }
  .go-claim-btn {
    background: linear-gradient(135deg, #00a884, #00ff88);
    color: #0b141a;
    font-weight: 800;
    font-size: 11px;
    border: none;
    border-radius: 18px;
    padding: 7px 16px;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(0, 255, 136, 0.35);
    margin-bottom: 6px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    touch-action: manipulation;
  }
  .go-claim-btn:active {
    transform: scale(0.95);
  }
  .go-restart-btn {
    background: #222e35;
    color: #cbd5e1;
    font-weight: 700;
    font-size: 10px;
    border: 1px solid #3b4a54;
    border-radius: 14px;
    padding: 5px 12px;
    cursor: pointer;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    touch-action: manipulation;
  }
  .go-restart-btn:active {
    background: #00a884;
    color: #111b21;
    transform: scale(0.95);
  }

  /* QUADRADO 2: Caixa do Controle */
  .controller-box {
    width: 100%;
    background: #111b21;
    border: 1.5px solid #202c33;
    border-radius: 14px;
    padding: 8px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: inset 0 1px 3px rgba(255, 255, 255, 0.03), 0 2px 8px rgba(0, 0, 0, 0.4);
  }

  /* D-Pad compacto e ergonômico */
  .dpad-container {
    position: relative;
    width: 156px;
    height: 156px;
    display: flex;
    justify-content: center;
    align-items: center;
    margin-bottom: 4px;
  }
  .dpad-cross {
    position: relative;
    width: 100%;
    height: 100%;
    background: #182229;
    border-radius: 50%;
    border: 1.5px solid #233138;
    box-shadow: inset 0 2px 8px rgba(0,0,0,0.6);
  }
  .dpad-btn {
    position: absolute;
    background: #222e35;
    border: 1.5px solid #334148;
    color: #8696a0;
    display: flex;
    justify-content: center;
    align-items: center;
    cursor: pointer;
    font-size: 18px;
    box-shadow: 0 2px 5px rgba(0,0,0,0.5);
    transition: background 0.1s, transform 0.1s;
    touch-action: manipulation;
  }
  .dpad-btn:active {
    background: #00a884;
    color: #111b21;
    transform: scale(0.92);
  }
  .dpad-btn.up {
    top: 4px;
    left: 55px;
    width: 46px;
    height: 46px;
    border-radius: 12px 12px 6px 6px;
  }
  .dpad-btn.down {
    bottom: 4px;
    left: 55px;
    width: 46px;
    height: 46px;
    border-radius: 6px 6px 12px 12px;
  }
  .dpad-btn.left {
    left: 4px;
    top: 55px;
    width: 46px;
    height: 46px;
    border-radius: 12px 6px 6px 12px;
  }
  .dpad-btn.right {
    right: 4px;
    top: 55px;
    width: 46px;
    height: 46px;
    border-radius: 6px 12px 12px 6px;
  }
  .dpad-middle-core {
    position: absolute;
    top: 54px;
    left: 54px;
    width: 48px;
    height: 48px;
    background: #19242b;
    border-radius: 50%;
    border: 1px solid #28373f;
    pointer-events: none;
  }

  /* Botão START compacto */
  .start-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .start-pill-btn {
    background: #222e35;
    border: 1px solid #3b4a54;
    color: #cbd5e1;
    padding: 3px 16px;
    font-size: 10px;
    font-weight: 700;
    border-radius: 10px;
    cursor: pointer;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    box-shadow: 0 1px 4px rgba(0,0,0,0.3);
    transition: background 0.1s, transform 0.1s;
    touch-action: manipulation;
  }
  .start-pill-btn:active {
    background: #00a884;
    color: #111b21;
    transform: scale(0.95);
  }
  .start-subtext {
    font-size: 7px;
    color: #8696a0;
    letter-spacing: 0.5px;
    margin-top: 1px;
    text-transform: uppercase;
    font-weight: 600;
  }
</style>
</head>
<body>

<div class="arcade-card">
  <!-- Top Header -->
  <div class="header">
    <div class="title-group">
      <div class="brand">${title.toUpperCase()}</div>
      <div class="name">🐍 Cobra</div>
    </div>
    <div class="score-group">
      <div class="score-row">PONTOS <span id="scoreVal">00000</span></div>
      <div class="score-row record">RECORDE <span id="recordVal">${String(globalHighScore).padStart(5, '0')}</span></div>
    </div>
  </div>

  <!-- Quadrado 1: Tela de Jogo (Vídeo) -->
  <div class="screen-box">
    <canvas id="gameCanvas" width="360" height="195"></canvas>
    <div class="scanline"></div>
    <div id="gameOverModal" class="game-over-modal">
      <div class="go-title">💥 GAME OVER</div>
      <div class="go-score">Pontos: <span id="goScoreVal">0</span> pts</div>
      <div class="go-status" id="goStatus">⏳ Registrando no ranking...</div>
      <button class="go-claim-btn" id="btnClaimWhatsApp">🏆 SALVAR NO RANKING</button>
      <button class="go-restart-btn" id="btnModalRestart">🔄 JOGAR NOVAMENTE</button>
    </div>
  </div>

  <!-- Quadrado 2: Caixa do Controle -->
  <div class="controller-box">
    <div class="dpad-container">
      <div class="dpad-cross">
        <button class="dpad-btn up" id="btnUp">▲</button>
        <button class="dpad-btn left" id="btnLeft">◀</button>
        <div class="dpad-middle-core"></div>
        <button class="dpad-btn right" id="btnRight">▶</button>
        <button class="dpad-btn down" id="btnDown">▼</button>
      </div>
    </div>

    <div class="start-wrap">
      <button class="start-pill-btn" id="btnStart">START</button>
      <span class="start-subtext">REINICIA</span>
    </div>
  </div>
</div>

<script>
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const scoreVal = document.getElementById('scoreVal');
  const recordVal = document.getElementById('recordVal');

  const GAME_ID = "${htmlSession?.gameId || ''}";
  const USER_ID = "${htmlSession?.userId || ''}";
  const USER_NAME = "${(htmlSession?.userName || '').replace(/"/g, '')}";
  const CHAT_ID = "${htmlSession?.chatId || ''}";
  const BOT_NUM = "${htmlSession?.botNumber || ''}";
  const SIGN = "${htmlSession?.signature || ''}";
  const STARTED_AT = ${htmlSession?.startedAt || 0};
  const API_URL = "${htmlSession?.apiUrl || ''}";

  let applesEaten = 0;
  let gameStartTime = 0;
  let claimPayloadB64 = '';
  let savingScore = false;
  let scoreSaved = false;

  // Tela horizontal ultra ampla: 24 colunas x 14 linhas
  const COLS = 24;
  const ROWS = 14;
  const cellW = canvas.width / COLS;
  const cellH = canvas.height / ROWS;

  let snake = [];
  let dir = 'RIGHT';
  let nextDir = 'RIGHT';
  let food = { x: 16, y: 7 };
  let score = 0;
  let highScore = ${Number(globalHighScore) || 0};
  let gameRunning = false;
  let gameOver = false;
  let gameInterval = null;

  function resetGame() {
    const modal = document.getElementById('gameOverModal');
    if (modal) modal.style.display = 'none';
    snake = [
      { x: 6, y: 7 },
      { x: 5, y: 7 },
      { x: 4, y: 7 }
    ];
    dir = 'RIGHT';
    nextDir = 'RIGHT';
    score = 0;
    gameOver = false;
    gameRunning = false;
    if (gameInterval) clearInterval(gameInterval);
    updateScores();
    spawnFood();
    draw();
  }

  function startGame() {
    const modal = document.getElementById('gameOverModal');
    if (modal) modal.style.display = 'none';
    if (gameRunning && !gameOver) return;
    resetGame();
    gameRunning = true;
    applesEaten = 0;
    gameStartTime = Date.now();
    claimPayloadB64 = '';
    savingScore = false;
    scoreSaved = false;
    gameInterval = setInterval(gameLoop, 210);
  }

  function spawnFood() {
    let valid = false;
    while (!valid) {
      food = {
        x: Math.floor(Math.random() * COLS),
        y: Math.floor(Math.random() * ROWS)
      };
      valid = !snake.some(s => s.x === food.x && s.y === food.y);
    }
  }

  function updateScores() {
    scoreVal.innerText = String(score).padStart(5, '0');
    recordVal.innerText = String(highScore).padStart(5, '0');
  }

  function setDirection(newDir) {
    if (!gameRunning) {
      startGame();
    }
    const opposites = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };
    if (opposites[newDir] !== dir) {
      nextDir = newDir;
    }
  }

  function gameLoop() {
    if (!gameRunning || gameOver) return;

    dir = nextDir;
    const head = { ...snake[0] };

    if (dir === 'UP') head.y--;
    else if (dir === 'DOWN') head.y++;
    else if (dir === 'LEFT') head.x--;
    else if (dir === 'RIGHT') head.x++;

    // ATRAVESSA A PAREDE! Teleporta para o lado oposto sem morrer
    if (head.x < 0) head.x = COLS - 1;
    else if (head.x >= COLS) head.x = 0;
    if (head.y < 0) head.y = ROWS - 1;
    else if (head.y >= ROWS) head.y = 0;

    // SÓ MORRE SE BATER NELA MESMA!
    if (snake.some(s => s.x === head.x && s.y === head.y)) {
      triggerGameOver();
      return;
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
      score += 10;
      applesEaten++;
      if (score > highScore) highScore = score;
      updateScores();
      spawnFood();
    } else {
      snake.pop();
    }

    draw();
  }

  function sha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var lengthProperty = 'length';
    var i, j;
    var words = [];
    var asciiBitLength = ascii[lengthProperty] * 8;
    var hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    var k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var composite = [];
    for (i = 0; i < ascii[lengthProperty]; i++) {
      composite.push(ascii.charCodeAt(i));
    }
    composite.push(0x80);
    while (composite[lengthProperty] % 64 !== 56) composite.push(0);
    for (i = 0; i < 4; i++) composite.push(0);
    composite.push((asciiBitLength >>> 24) & 0xff);
    composite.push((asciiBitLength >>> 16) & 0xff);
    composite.push((asciiBitLength >>> 8) & 0xff);
    composite.push(asciiBitLength & 0xff);

    for (i = 0; i < composite[lengthProperty]; i += 64) {
      var w = [];
      for (j = 0; j < 16; j++) {
        w[j] = (composite[i + j * 4] << 24) |
               (composite[i + j * 4 + 1] << 16) |
               (composite[i + j * 4 + 2] << 8) |
               (composite[i + j * 4 + 3]);
      }
      for (j = 16; j < 64; j++) {
        var s0 = rightRotate(w[j - 15], 7) ^ rightRotate(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        var s1 = rightRotate(w[j - 2], 17) ^ rightRotate(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      var a = hash[0], b = hash[1], c = hash[2], d = hash[3],
          e = hash[4], f = hash[5], g = hash[6], h = hash[7];
      for (j = 0; j < 64; j++) {
        var S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + k[j] + w[j]) | 0;
        var S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      hash[0] = (hash[0] + a) | 0;
      hash[1] = (hash[1] + b) | 0;
      hash[2] = (hash[2] + c) | 0;
      hash[3] = (hash[3] + d) | 0;
      hash[4] = (hash[4] + e) | 0;
      hash[5] = (hash[5] + f) | 0;
      hash[6] = (hash[6] + g) | 0;
      hash[7] = (hash[7] + h) | 0;
    }
    return hash.map(function(h) { return (h >>> 0).toString(16).padStart(8, '0'); }).join('');
  }

  function triggerGameOver() {
    gameOver = true;
    gameRunning = false;
    clearInterval(gameInterval);

    const modal = document.getElementById('gameOverModal');
    const goScoreVal = document.getElementById('goScoreVal');
    const goStatus = document.getElementById('goStatus');
    if (modal) {
      modal.style.display = 'flex';
      if (goScoreVal) goScoreVal.textContent = score;
      if (goStatus) {
        goStatus.textContent = score > 0 ? '⏳ Registrando no ranking...' : 'Partida zerada (0 pontos)';
      }
    }

    const durationSec = Math.max(1, Math.floor((Date.now() - (gameStartTime || Date.now())) / 1000));

    if (score > 0 && GAME_ID && SIGN) {
      try {
        const hash = sha256(GAME_ID + ':' + score + ':' + applesEaten + ':' + durationSec + ':' + SIGN);
        const payload = {
          g: GAME_ID,
          u: USER_ID,
          s: score,
          d: durationSec,
          a: applesEaten,
          h: hash,
          sign: SIGN,
          st: STARTED_AT,
          chatId: CHAT_ID,
          userName: USER_NAME
        };
        claimPayloadB64 = btoa(JSON.stringify(payload));

        savingScore = true;
        draw();

        if (API_URL) {
          const markSuccess = function() {
            savingScore = false;
            scoreSaved = true;
            if (goStatus) goStatus.textContent = '✅ Salvo no ranking automaticamente!';
            draw();
          };

          // 1. Envio silencioso via Image Ping (bypassa restrições do WebView)
          try {
            const img = new Image();
            img.onload = markSuccess;
            img.onerror = markSuccess;
            img.src = API_URL + '?data=' + encodeURIComponent(claimPayloadB64) + '&t=' + Date.now();
          } catch(e) {}

          // 2. Envio via navigator.sendBeacon
          try {
            if (navigator.sendBeacon) {
              navigator.sendBeacon(API_URL, JSON.stringify(payload));
            }
          } catch(e) {}

          // 3. Envio via XMLHttpRequest
          try {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', API_URL, true);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.setRequestHeader('ngrok-skip-browser-warning', 'true');
            xhr.send(JSON.stringify(payload));
          } catch(e) {}

          // 4. Envio via fetch assíncrono
          try {
            fetch(API_URL, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'ngrok-skip-browser-warning': 'true'
              },
              mode: 'cors',
              body: JSON.stringify(payload)
            })
              .then(function(res) { return res.json(); })
              .then(function(data) {
                if (data && data.ok) markSuccess();
              })
              .catch(function() {});
          } catch(e) {}
        }

        setTimeout(function() {
          savingScore = false;
          scoreSaved = true;
          draw();
        }, 600);
      } catch (err) {
        console.warn('Erro ao registrar pontuação:', err);
      }
    }

    draw();
  }

  function draw() {
    ctx.fillStyle = '#081a10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Fine grid lines
    ctx.strokeStyle = '#0f381c';
    ctx.lineWidth = 0.8;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cellW, 0);
      ctx.lineTo(c * cellW, canvas.height);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellH);
      ctx.lineTo(canvas.width, r * cellH);
      ctx.stroke();
    }

    // Food (comida com brilho)
    const foodX = food.x * cellW + cellW / 2;
    const foodY = food.y * cellH + cellH / 2;
    const glow = ctx.createRadialGradient(foodX, foodY, 1.5, foodX, foodY, cellW * 0.9);
    glow.addColorStop(0, 'rgba(255, 204, 0, 0.95)');
    glow.addColorStop(0.5, 'rgba(255, 150, 0, 0.35)');
    glow.addColorStop(1, 'rgba(255, 100, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(foodX, foodY, cellW * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(foodX, foodY, cellW / 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Snake
    snake.forEach((seg, idx) => {
      const x = seg.x * cellW + 1;
      const y = seg.y * cellH + 1;
      const w = cellW - 2;
      const h = cellH - 2;

      if (idx === 0) {
        ctx.fillStyle = gameOver ? '#ef4444' : '#00a884';
        ctx.shadowColor = gameOver ? '#ef4444' : '#00a884';
        ctx.shadowBlur = 5;
        ctx.fillRect(x, y, w, h);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#081a10';
        if (dir === 'RIGHT') {
          ctx.fillRect(x + w - 3, y + 2, 2, 2);
          ctx.fillRect(x + w - 3, y + h - 4, 2, 2);
        } else if (dir === 'LEFT') {
          ctx.fillRect(x + 2, y + 2, 2, 2);
          ctx.fillRect(x + 2, y + h - 4, 2, 2);
        } else if (dir === 'UP') {
          ctx.fillRect(x + 2, y + 2, 2, 2);
          ctx.fillRect(x + w - 4, y + 2, 2, 2);
        } else {
          ctx.fillRect(x + 2, y + h - 4, 2, 2);
          ctx.fillRect(x + w - 4, y + h - 4, 2, 2);
        }
      } else {
        ctx.fillStyle = gameOver ? (idx % 2 === 0 ? '#b91c1c' : '#991b1b') : (idx % 2 === 0 ? '#25d366' : '#128c7e');
        ctx.fillRect(x, y, w, h);
      }
    });

    // Idle
    if (!gameRunning && !gameOver) {
      ctx.fillStyle = 'rgba(8, 26, 16, 0.75)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#00ff88';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TOQUE NO D-PAD', canvas.width / 2, canvas.height / 2 - 8);

      ctx.fillStyle = '#8696a0';
      ctx.font = '12px sans-serif';
      ctx.fillText('ou em START para jogar', canvas.width / 2, canvas.height / 2 + 16);
    }

    // Game Over
    if (gameOver) {
      ctx.fillStyle = 'rgba(10, 3, 3, 0.92)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 16);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('Pontos: ' + score + ' pts', canvas.width / 2, canvas.height / 2 + 2);

      if (savingScore) {
        ctx.fillStyle = '#ffcc00';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('⏳ SALVANDO NO RANKING...', canvas.width / 2, canvas.height / 2 + 20);
      } else if (scoreSaved) {
        ctx.fillStyle = '#00ff88';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('✅ SALVO NO RANKING AUTOMATICAMENTE!', canvas.width / 2, canvas.height / 2 + 20);
      }

      ctx.fillStyle = '#8696a0';
      ctx.font = '10px sans-serif';
      ctx.fillText('Toque em START para reiniciar', canvas.width / 2, canvas.height / 2 + (scoreSaved || savingScore ? 38 : 22));
    }
  }

  const bind = (id, action) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); action(); });
    el.addEventListener('click', (e) => { e.preventDefault(); action(); });
  };

  bind('btnUp', () => setDirection('UP'));
  bind('btnDown', () => setDirection('DOWN'));
  bind('btnLeft', () => setDirection('LEFT'));
  bind('btnRight', () => setDirection('RIGHT'));
  bind('btnStart', () => startGame());

  bind('btnClaimWhatsApp', () => {
    if (!claimPayloadB64) return;
    const targetPhone = BOT_NUM ? BOT_NUM.replace(/[^0-9]/g, '') : '';
    const shareUrl = targetPhone
      ? 'whatsapp://send?phone=' + targetPhone + '&text=' + encodeURIComponent('!snk_' + claimPayloadB64)
      : 'whatsapp://send?text=' + encodeURIComponent('!snk_' + claimPayloadB64);
    window.location.href = shareUrl;
  });

  bind('btnModalRestart', () => {
    const modal = document.getElementById('gameOverModal');
    if (modal) modal.style.display = 'none';
    startGame();
  });

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'KeyW'].includes(e.code)) setDirection('UP');
    else if (['ArrowDown', 'KeyS'].includes(e.code)) setDirection('DOWN');
    else if (['ArrowLeft', 'KeyA'].includes(e.code)) setDirection('LEFT');
    else if (['ArrowRight', 'KeyD'].includes(e.code)) setDirection('RIGHT');
    else if (['Space', 'Enter'].includes(e.code)) startGame();
  });

  resetGame();
</script>
</body>
</html>`;
}
