import 'dotenv/config';
import crypto from 'node:crypto';
import { createCanvas } from 'canvas';
import * as userController from '../bot/controllers/UserController.js';
import SnakeScore from '../database/models/SnakeScore.js';

export type SnakeDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface SnakeSession {
  chatId: string;
  userId: string;
  userNumber: string;
  messageKey?: any;
  snake: { x: number; y: number }[];
  direction: SnakeDirection;
  food: { x: number; y: number };
  score: number;
  highScore: number;
  gameOver: boolean;
  updatedAt: number;
}

export interface HtmlGameSession {
  gameId: string;
  userId: string;
  userName: string;
  chatId: string;
  botNumber: string;
  apiUrl?: string;
  signature: string;
  startedAt: number;
  claimed: boolean;
}

export class SnakeGameService {
  private static sessions = new Map<string, SnakeSession>();
  private static highScores = new Map<string, number>();
  private static htmlSessions = new Map<string, HtmlGameSession>();
  private static claimedGameIds = new Set<string>();
  private static get SECRET_SALT(): string {
    return process.env.JWT_SECRET || 'masterbot_snake_secret_salt_2026';
  }

  public static readonly COLS = 15;
  public static readonly ROWS = 13;

  private static getSessionKey(chatId: string, userId: string): string {
    return `${chatId}_${userId}`;
  }

  public static getSession(chatId: string, userId: string): SnakeSession | undefined {
    return this.sessions.get(this.getSessionKey(chatId, userId));
  }

  public static getSessionByMessageId(messageId: string): SnakeSession | undefined {
    for (const session of this.sessions.values()) {
      if (session.messageKey?.id === messageId) {
        return session;
      }
    }
    return undefined;
  }

  public static startNewGame(chatId: string, userId: string, userNumber: string): SnakeSession {
    const key = this.getSessionKey(chatId, userId);
    const existing = this.sessions.get(key);
    const savedHighScore = this.highScores.get(userId) || existing?.highScore || 0;

    const initialSnake = [
      { x: 5, y: 6 },
      { x: 4, y: 6 },
      { x: 3, y: 6 },
      { x: 2, y: 6 },
    ];

    const food = this.generateRandomFood(initialSnake);

    const session: SnakeSession = {
      chatId,
      userId,
      userNumber,
      snake: initialSnake,
      direction: 'RIGHT',
      food,
      score: 0,
      highScore: savedHighScore,
      gameOver: false,
      updatedAt: Date.now(),
    };

    this.sessions.set(key, session);
    return session;
  }

  public static endGame(chatId: string, userId: string): void {
    const key = this.getSessionKey(chatId, userId);
    this.sessions.delete(key);
  }

  private static generateRandomFood(snake: { x: number; y: number }[]): { x: number; y: number } {
    let food: { x: number; y: number };
    let collision: boolean;
    do {
      food = {
        x: Math.floor(Math.random() * this.COLS),
        y: Math.floor(Math.random() * this.ROWS),
      };
      collision = snake.some((seg) => seg.x === food.x && seg.y === food.y);
    } while (collision);
    return food;
  }

  public static async step(
    session: SnakeSession,
    newDirection?: SnakeDirection,
  ): Promise<{ gameOver: boolean; pointsGained: number }> {
    if (session.gameOver) {
      return { gameOver: true, pointsGained: 0 };
    }

    session.updatedAt = Date.now();

    // Valida se a nova direção não é o sentido oposto exato (180°)
    if (newDirection) {
      const opposites: Record<SnakeDirection, SnakeDirection> = {
        UP: 'DOWN',
        DOWN: 'UP',
        LEFT: 'RIGHT',
        RIGHT: 'LEFT',
      };
      if (opposites[newDirection] !== session.direction) {
        session.direction = newDirection;
      }
    }

    const head = { ...session.snake[0] };
    switch (session.direction) {
      case 'UP':
        head.y -= 1;
        break;
      case 'DOWN':
        head.y += 1;
        break;
      case 'LEFT':
        head.x -= 1;
        break;
      case 'RIGHT':
        head.x += 1;
        break;
    }

    // Colisão com as paredes do mapa
    if (head.x < 0 || head.x >= this.COLS || head.y < 0 || head.y >= this.ROWS) {
      session.gameOver = true;
      await this.handleGameOver(session);
      return { gameOver: true, pointsGained: 0 };
    }

    // Colisão com o próprio corpo
    const bitSelf = session.snake.some((seg) => seg.x === head.x && seg.y === head.y);
    if (bitSelf) {
      session.gameOver = true;
      await this.handleGameOver(session);
      return { gameOver: true, pointsGained: 0 };
    }

    // Move a cabeça para a nova posição
    session.snake.unshift(head);

    let pointsGained = 0;
    // Checa se comeu a comida
    if (head.x === session.food.x && head.y === session.food.y) {
      pointsGained = 10;
      session.score += pointsGained;
      if (session.score > session.highScore) {
        session.highScore = session.score;
        this.highScores.set(session.userId, session.highScore);
      }
      session.food = this.generateRandomFood(session.snake);
    } else {
      // Remove a cauda se não comeu comida
      session.snake.pop();
    }

    return { gameOver: false, pointsGained };
  }

  private static async handleGameOver(session: SnakeSession): Promise<void> {
    if (session.score > 0) {
      try {
        // Salva pontuação no ranking global / banco de dados
        await this.saveScore(
          session.userId,
          session.userNumber,
          session.chatId,
          session.score,
        );

        const { XPService } = await import('./XPService.js');
        const xpEarned = Math.min(session.score * 2, 200);
        await XPService.addBonusXP('BD_BOT', session.userId, xpEarned, {
          reason: 'snake_arcade',
          score: session.score,
        });
      } catch (err) {
        console.error('[SNAKE] Erro ao creditar XP / salvar ranking:', err);
      }
    }
  }

  public static async saveScore(
    userId: string,
    userName: string,
    chatId: string | null,
    score: number,
  ): Promise<{ isNewRecord: boolean; previousScore: number; score: number }> {
    if (score < 0) score = 0;
    try {
      const existing = await SnakeScore.findOne({ where: { user_id: userId } });
      if (existing) {
        const previousScore = existing.score;
        const isNewRecord = score > previousScore;
        existing.matches_played = (existing.matches_played || 0) + 1;
        if (userName) existing.user_name = userName;
        if (isNewRecord) {
          existing.score = score;
          if (chatId) existing.chat_id = chatId;
        }
        await existing.save();
        this.highScores.set(userId, existing.score);
        return { isNewRecord, previousScore, score: existing.score };
      } else {
        const created = await SnakeScore.create({
          user_id: userId,
          user_name: userName || 'Jogador',
          chat_id: chatId,
          score,
          matches_played: 1,
        });
        this.highScores.set(userId, score);
        return { isNewRecord: true, previousScore: 0, score };
      }
    } catch (err) {
      console.error('[SNAKE] Erro ao salvar pontuação:', err);
      return { isNewRecord: false, previousScore: 0, score };
    }
  }

  public static async getGlobalTop(limit = 10): Promise<SnakeScore[]> {
    try {
      return await SnakeScore.findAll({
        order: [['score', 'DESC']],
        limit,
      });
    } catch (err) {
      console.error('[SNAKE] Erro ao buscar ranking global:', err);
      return [];
    }
  }

  public static async getGroupTop(chatId: string, limit = 10): Promise<SnakeScore[]> {
    try {
      return await SnakeScore.findAll({
        where: { chat_id: chatId },
        order: [['score', 'DESC']],
        limit,
      });
    } catch (err) {
      console.error('[SNAKE] Erro ao buscar ranking do grupo:', err);
      return [];
    }
  }

  public static async getGlobalRecord(): Promise<number> {
    try {
      const top = await SnakeScore.findOne({
        order: [['score', 'DESC']],
        attributes: ['score'],
      });
      return top ? top.score : 0;
    } catch (err) {
      console.error('[SNAKE] Erro ao buscar recorde global:', err);
      return 0;
    }
  }

  public static async getUserScore(userId: string): Promise<SnakeScore | null> {
    try {
      return await SnakeScore.findOne({ where: { user_id: userId } });
    } catch (err) {
      console.error('[SNAKE] Erro ao buscar pontuação do usuário:', err);
      return null;
    }
  }

  public static async getPublicTunnelUrl(): Promise<string> {
    // 1. Tenta ler o túnel Cloudflare ativo (.tunnel_url)
    try {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const tunnelFile = path.resolve(process.cwd(), '.tunnel_url');
      if (fs.existsSync(tunnelFile)) {
        const url = fs.readFileSync(tunnelFile, 'utf8').trim();
        if (url.startsWith('https://')) {
          return url;
        }
      }
    } catch {}

    // 2. Fallback para ngrok
    try {
      const resp = await fetch('http://127.0.0.1:4040/api/tunnels', {
        signal: (AbortSignal as any).timeout ? (AbortSignal as any).timeout(1500) : undefined,
      });
      if (resp.ok) {
        const data: any = await resp.json();
        const httpsTunnel = data?.tunnels?.find(
          (t: any) => t.proto === 'https' || (t.public_url && t.public_url.startsWith('https')),
        );
        if (httpsTunnel?.public_url) {
          return httpsTunnel.public_url;
        }
        if (data?.tunnels?.[0]?.public_url) {
          return data.tunnels[0].public_url;
        }
      }
    } catch {
      // ngrok offline ou timeout
    }
    return '';
  }

  public static async resetScores(): Promise<void> {
    try {
      await SnakeScore.destroy({ where: {}, truncate: true });
      this.highScores.clear();
      this.claimedGameIds.clear();
      console.log('[SNAKE] Pontuações zeradas com sucesso!');
    } catch (err) {
      console.error('[SNAKE] Erro ao zerar pontuações:', err);
    }
  }

  public static createHtmlSession(
    userId: string,
    userName: string,
    chatId: string,
    botNumber: string,
    apiUrl?: string,
  ): HtmlGameSession {
    const gameId = 'snk_' + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
    const startedAt = Date.now();
    const signature = crypto
      .createHmac('sha256', this.SECRET_SALT)
      .update(`${gameId}:${userId}:${startedAt}`)
      .digest('hex');

    const session: HtmlGameSession = {
      gameId,
      userId,
      userName,
      chatId,
      botNumber,
      apiUrl,
      signature,
      startedAt,
      claimed: false,
    };

    this.htmlSessions.set(gameId, session);
    return session;
  }

  public static verifyAndClaimHtmlScore(
    sender: string,
    payloadObj: {
      g: string;
      u: string;
      s: number;
      d: number;
      a: number;
      h: string;
      sign?: string;
      st?: number;
      chatId?: string;
      userName?: string;
    },
  ): {
    success: boolean;
    error?: string;
    score?: number;
    userName?: string;
    chatId?: string;
  } {
    const { g: gameId, u: userId, s: score, d: duration, a: apples, h: clientHash } = payloadObj;

    if (!gameId || typeof score !== 'number' || score < 0) {
      return { success: false, error: 'Dados inválidos da partida.' };
    }

    // Validação de jogador (quem envia precisa ser o dono do jogo)
    const cleanSender = (sender || '').replace(/:[0-9]+/, '').split('@')[0];
    const cleanUserId = (userId || '').replace(/:[0-9]+/, '').split('@')[0];
    if (cleanSender && cleanUserId && cleanSender !== cleanUserId && !cleanSender.includes(cleanUserId) && !cleanUserId.includes(cleanSender)) {
      return { success: false, error: 'Esta pontuação pertence a outro jogador.' };
    }

    if (this.claimedGameIds.has(gameId)) {
      return { success: false, error: 'Esta pontuação já foi registrada anteriormente.' };
    }

    let session = this.htmlSessions.get(gameId);
    if (session?.claimed) {
      return { success: false, error: 'Esta pontuação já foi registrada anteriormente.' };
    }

    let sessionSign = session?.signature;
    let userName = session?.userName || payloadObj.userName || 'Jogador';
    let chatId = session?.chatId || payloadObj.chatId;

    if (!sessionSign) {
      // Se a sessão em memória não existe (ex: bot reiniciado), valida assinatura stateless com múltiplos sais possíveis
      if (payloadObj.sign && payloadObj.st) {
        const candidateSalts = [
          process.env.JWT_SECRET,
          'dgfouag32u8yr9497GJDOUWGDEOUW7t9793t5a75s87e5gljbljg()*&¨&$%LKhljhelj',
          'masterbot_snake_secret_salt_2026',
        ].filter(Boolean) as string[];

        for (const salt of candidateSalts) {
          const computedSign = crypto
            .createHmac('sha256', salt)
            .update(`${gameId}:${userId}:${payloadObj.st}`)
            .digest('hex');
          if (computedSign === payloadObj.sign) {
            sessionSign = computedSign;
            break;
          }
        }
      }
    }

    if (!sessionSign) {
      return { success: false, error: 'Sessão de jogo não encontrada ou expirada.' };
    }

    // Limite máximo teórico do tabuleiro (3360 pontos)
    if (score > 3360) {
      return { success: false, error: 'Pontuação excede o limite do jogo.' };
    }

    // Validação matemática do tempo:
    const expectedApples = Math.floor(score / 10);
    if (expectedApples > 0) {
      const minRequiredSeconds = Math.max(1, Math.floor(expectedApples * 0.3));
      if (duration < minRequiredSeconds && duration > 0) {
        return { success: false, error: 'Duração da partida incompatível com a pontuação alcançada.' };
      }
    }

    // Validação criptográfica do hash do cliente
    const expectedHash = crypto
      .createHash('sha256')
      .update(`${gameId}:${score}:${apples}:${duration}:${sessionSign}`)
      .digest('hex');

    if (clientHash !== expectedHash) {
      return { success: false, error: 'Assinatura criptográfica do placar inválida.' };
    }

    // Marca como resgatada
    if (session) session.claimed = true;
    this.claimedGameIds.add(gameId);

    return {
      success: true,
      score,
      userName,
      chatId,
    };
  }

  public static async claimScoreFromToken(
    sock: any,
    msg: any,
    messageContent: any,
    token: string,
  ): Promise<boolean> {
    const { id_chat, sender, pushName } = messageContent;

    try {
      const decodedJson = Buffer.from(token, 'base64').toString('utf8');
      const payload = JSON.parse(decodedJson);

      const verification = this.verifyAndClaimHtmlScore(sender, payload);
      if (!verification.success) {
        if (verification.error === 'Esta pontuação já foi registrada anteriormente.') {
          await sock.replyText(
            id_chat,
            `✅ *Pontuação já registrada!* Sua partida de *${payload.s || 0} pontos* já foi salva com sucesso no ranking! Digite *!topsnake* para conferir sua posição! 🏆`,
            msg,
          );
          return true;
        }
        await sock.replyText(
          id_chat,
          `❌ *Falha ao validar pontuação do Snake:* ${verification.error || 'Token inválido'}`,
          msg,
        );
        return true;
      }

      const score = verification.score || 0;
      const userName = pushName || verification.userName || sender.replace(/@.+/, '');

      const result = await this.saveScore(sender, userName, id_chat, score);

      // Bônus XP
      try {
        const { XPService } = await import('./XPService.js');
        const xpEarned = Math.min(score * 2, 200);
        await XPService.addBonusXP('BD_BOT', sender, xpEarned, {
          reason: 'snake_arcade_html',
          score,
        });
      } catch {}

      const globalRecord = await this.getGlobalRecord();

      if (result.isNewRecord) {
        if (score >= globalRecord) {
          await sock.replyText(
            id_chat,
            `👑 *INCRÍVEL! VOCÊ BATEU O RECORDE MUNDIAL!* 👑\n\n` +
            `👤 Jogador: *${userName}*\n` +
            `🎯 Novo Recorde Global: *${score} PONTOS*!\n\n` +
            `🏆 Seu nome está no topo do *!topsnake*! Parabéns! 🥇`,
            msg,
          );
        } else {
          await sock.replyText(
            id_chat,
            `🎉 *PARABÉNS! NOVO RECORDE PESSOAL!* 🎉\n\n` +
            `👤 Jogador: *${userName}*\n` +
            `🎯 Seu novo melhor placar: *${score} PONTOS*!\n` +
            `🏆 Veja sua posição no ranking com *!topsnake*!`,
            msg,
          );
        }
      } else {
        await sock.replyText(
          id_chat,
          `🎮 *PONTUAÇÃO REGISTRADA AUTOMATICAMENTE!* 🐍\n\n` +
          `👤 Jogador: *${userName}*\n` +
          `🎯 Pontos nesta partida: *${score}*\n` +
          `⭐ Seu recorde pessoal continua: *${result.score} PONTOS*\n\n` +
          `Continue jogando com *!snake* para superar seu recorde! 💪`,
          msg,
        );
      }

      return true;
    } catch (err) {
      console.error('[SNAKE] Erro ao decodificar token de pontuação:', err);
      await sock.replyText(id_chat, '❌ Token de pontuação inválido ou corrompido.', msg);
      return true;
    }
  }

  public static render(session: SnakeSession): Buffer {
    const width = 500;
    const height = 750;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    // 1. Chassis do Fliperama
    ctx.fillStyle = '#12161a';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#262d35';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, width - 12, height - 12);

    // 2. Cabeçalho
    ctx.fillStyle = '#6c7a89';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('MASTER BOT ARCADE', 40, 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('🐍 Cobra', 40, 72);

    // Placar
    ctx.fillStyle = '#8c9ba5';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('PONTOS', 290, 50);
    ctx.fillStyle = '#00ff66';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(String(session.score).padStart(5, '0'), 290, 72);

    ctx.fillStyle = '#8c9ba5';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('RECORDE', 390, 50);
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(String(session.highScore).padStart(5, '0'), 390, 72);

    // 3. Moldura e Tela CRT
    const screenX = 35;
    const screenY = 95;
    const screenW = 430;
    const screenH = 380;

    // Moldura externa da tela
    ctx.fillStyle = '#0e1317';
    ctx.fillRect(screenX - 6, screenY - 6, screenW + 12, screenH + 12);
    ctx.strokeStyle = '#1e262c';
    ctx.lineWidth = 2;
    ctx.strokeRect(screenX - 6, screenY - 6, screenW + 12, screenH + 12);

    // Fundo verde escuro estilo radar militar
    ctx.fillStyle = '#07150c';
    ctx.fillRect(screenX, screenY, screenW, screenH);

    const cellW = screenW / this.COLS;
    const cellH = screenH / this.ROWS;

    // Grade do Radar
    ctx.strokeStyle = '#0e2918';
    ctx.lineWidth = 1;
    for (let c = 0; c <= this.COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(screenX + c * cellW, screenY);
      ctx.lineTo(screenX + c * cellW, screenY + screenH);
      ctx.stroke();
    }
    for (let r = 0; r <= this.ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(screenX, screenY + r * cellH);
      ctx.lineTo(screenX + screenW, screenY + r * cellH);
      ctx.stroke();
    }

    // Comida Brilhante
    const foodCenterX = screenX + session.food.x * cellW + cellW / 2;
    const foodCenterY = screenY + session.food.y * cellH + cellH / 2;

    const glow = ctx.createRadialGradient(
      foodCenterX,
      foodCenterY,
      2,
      foodCenterX,
      foodCenterY,
      cellW,
    );
    glow.addColorStop(0, 'rgba(255, 204, 0, 0.95)');
    glow.addColorStop(0.5, 'rgba(255, 140, 0, 0.35)');
    glow.addColorStop(1, 'rgba(255, 100, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(foodCenterX, foodCenterY, cellW, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(foodCenterX, foodCenterY, cellW / 3, 0, Math.PI * 2);
    ctx.fill();

    // Cobrinha
    session.snake.forEach((seg, idx) => {
      const segX = screenX + seg.x * cellW + 2;
      const segY = screenY + seg.y * cellH + 2;
      const segW = cellW - 4;
      const segH = cellH - 4;

      if (idx === 0) {
        // Cabeça com brilho neon
        ctx.fillStyle = session.gameOver ? '#ef4444' : '#00ff88';
        ctx.shadowColor = session.gameOver ? '#ef4444' : '#00ff88';
        ctx.shadowBlur = 8;
        ctx.fillRect(segX, segY, segW, segH);
        ctx.shadowBlur = 0;

        // Olhos da cobra apontando para a direção atual
        ctx.fillStyle = '#07150c';
        if (session.direction === 'RIGHT') {
          ctx.fillRect(segX + segW - 5, segY + 4, 3, 3);
          ctx.fillRect(segX + segW - 5, segY + segH - 7, 3, 3);
        } else if (session.direction === 'LEFT') {
          ctx.fillRect(segX + 2, segY + 4, 3, 3);
          ctx.fillRect(segX + 2, segY + segH - 7, 3, 3);
        } else if (session.direction === 'UP') {
          ctx.fillRect(segX + 4, segY + 2, 3, 3);
          ctx.fillRect(segX + segW - 7, segY + 2, 3, 3);
        } else {
          ctx.fillRect(segX + 4, segY + segH - 5, 3, 3);
          ctx.fillRect(segX + segW - 7, segY + segH - 5, 3, 3);
        }
      } else {
        // Corpo segmentado
        ctx.fillStyle = session.gameOver
          ? idx % 2 === 0
            ? '#b91c1c'
            : '#991b1b'
          : idx % 2 === 0
            ? '#10b981'
            : '#059669';
        ctx.fillRect(segX, segY, segW, segH);
      }
    });

    // Efeito Scanlines CRT
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let y = screenY; y < screenY + screenH; y += 3) {
      ctx.fillRect(screenX, y, screenW, 1.5);
    }

    // Tela de Game Over Overlay
    if (session.gameOver) {
      ctx.fillStyle = 'rgba(15, 3, 3, 0.75)';
      ctx.fillRect(screenX, screenY, screenW, screenH);

      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 36px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', screenX + screenW / 2, screenY + screenH / 2 - 20);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`Pontuação: ${session.score} pts`, screenX + screenW / 2, screenY + screenH / 2 + 15);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.fillText('Envie START ou !snake para jogar de novo', screenX + screenW / 2, screenY + screenH / 2 + 45);
    }

    // 4. Controle D-Pad
    const ctrlCenterX = 250;
    const ctrlCenterY = 600;

    // Placa base
    ctx.fillStyle = '#181d22';
    ctx.beginPath();
    ctx.arc(ctrlCenterX, ctrlCenterY, 85, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#283038';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Cruz direcional
    const crossW = 44;
    const crossArm = 64;

    ctx.fillStyle = '#2b343d';
    ctx.fillRect(ctrlCenterX - crossW / 2, ctrlCenterY - crossArm, crossW, crossArm * 2);
    ctx.fillRect(ctrlCenterX - crossArm, ctrlCenterY - crossW / 2, crossArm * 2, crossW);

    // Disco central
    ctx.fillStyle = '#222930';
    ctx.beginPath();
    ctx.arc(ctrlCenterX, ctrlCenterY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Glifos das setas (destaca em verde a direção atual)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 16px sans-serif';

    ctx.fillStyle = session.direction === 'UP' && !session.gameOver ? '#00ff88' : '#8c9ba5';
    ctx.fillText('▲', ctrlCenterX, ctrlCenterY - 42);

    ctx.fillStyle = session.direction === 'DOWN' && !session.gameOver ? '#00ff88' : '#8c9ba5';
    ctx.fillText('▼', ctrlCenterX, ctrlCenterY + 42);

    ctx.fillStyle = session.direction === 'LEFT' && !session.gameOver ? '#00ff88' : '#8c9ba5';
    ctx.fillText('◀', ctrlCenterX - 42, ctrlCenterY);

    ctx.fillStyle = session.direction === 'RIGHT' && !session.gameOver ? '#00ff88' : '#8c9ba5';
    ctx.fillText('▶', ctrlCenterX + 42, ctrlCenterY);

    // Botão START
    ctx.fillStyle = '#222930';
    ctx.strokeStyle = '#323c46';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ctrlCenterX - 45, 692, 90, 24, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('START', ctrlCenterX, 704);

    ctx.fillStyle = '#64748b';
    ctx.font = '10px sans-serif';
    ctx.fillText('REINICIA', ctrlCenterX, 726);

    return canvas.toBuffer('image/png');
  }

  // Limpeza periódica de sessões inativas (a cada 10 min)
  public static initCleanup(): void {
    setInterval(() => {
      const now = Date.now();
      for (const [key, session] of this.sessions.entries()) {
        if (now - session.updatedAt > 10 * 60 * 1000) {
          this.sessions.delete(key);
        }
      }
      for (const [key, session] of this.htmlSessions.entries()) {
        if (now - session.startedAt > 60 * 60 * 1000) {
          this.htmlSessions.delete(key);
        }
      }
    }, 5 * 60 * 1000).unref();
  }
}

// Inicia a limpeza automática de partidas inativas
SnakeGameService.initCleanup();

export async function handleSnakeInput(
  sock: any,
  msg: any,
  messageContent?: any,
): Promise<boolean> {
  // 0. Intercepta validação automática de pontuação do HTML (!snk_...)
  if (messageContent?.textFull) {
    const rawText = messageContent.textFull.trim();
    if (rawText.startsWith('!snk_') || rawText.startsWith('snk_')) {
      const token = rawText.replace(/^!?snk_/, '').trim();
      await SnakeGameService.claimScoreFromToken(sock, msg, messageContent, token);
      return false;
    }
  }

  // 1. Checa se é uma reação com emoji direcional
  const reaction = msg.message?.reactionMessage;
  if (reaction) {
    const targetMsgId = reaction.key?.id;
    if (!targetMsgId) return true;

    const session = SnakeGameService.getSessionByMessageId(targetMsgId);
    if (!session) return true;

    const emoji = reaction.text;
    let dir: SnakeDirection | 'RESTART' | null = null;
    if (emoji === '⬆️' || emoji === '🔼') dir = 'UP';
    else if (emoji === '⬇️' || emoji === '🔽') dir = 'DOWN';
    else if (emoji === '⬅️' || emoji === '◀️') dir = 'LEFT';
    else if (emoji === '➡️' || emoji === '▶️') dir = 'RIGHT';
    else if (emoji === '🔄' || emoji === '🔁') dir = 'RESTART';

    if (dir) {
      await processSnakeAction(sock, session, dir);
      return false;
    }
  }

  // 2. Checa se é uma mensagem de texto (W/A/S/D ou direcionais)
  if (messageContent) {
    const { id_chat, sender, textFull } = messageContent;
    const text = (textFull || '').trim().toLowerCase();

    let dir: SnakeDirection | 'RESTART' | null = null;
    if (['w', 'cima', 'up', '8'].includes(text)) dir = 'UP';
    else if (['s', 'baixo', 'down', '2'].includes(text)) dir = 'DOWN';
    else if (['a', 'esquerda', 'left', 'esq', '4'].includes(text)) dir = 'LEFT';
    else if (['d', 'direita', 'right', 'dir', '6'].includes(text)) dir = 'RIGHT';
    else if (['start', 'reiniciar', 'reinicia', 'denovo'].includes(text)) dir = 'RESTART';

    if (dir) {
      const session = SnakeGameService.getSession(id_chat, sender);
      if (session) {
        if (!session.gameOver || dir === 'RESTART') {
          await processSnakeAction(sock, session, dir);
          return false;
        }
      }
    }
  }

  return true;
}

async function processSnakeAction(
  sock: any,
  session: SnakeSession,
  dir: SnakeDirection | 'RESTART',
): Promise<void> {
  try {
    if (dir === 'RESTART') {
      const restarted = SnakeGameService.startNewGame(session.chatId, session.userId, session.userNumber);
      const buffer = SnakeGameService.render(restarted);

      if (session.messageKey) {
        sock.deleteMessage(session.chatId, session.messageKey).catch(() => {});
      }

      const caption =
        `🕹️ *MASTER BOT ARCADE — COBRINHA* 🐍\n\n` +
        `👤 Jogador: *@${restarted.userNumber}*\n` +
        `📊 Pontuação: *${restarted.score}* | Recorde: *${restarted.highScore}*\n\n` +
        `🎮 *Controles:* Reaja ⬆️⬇️⬅️➡️ ou envie W/A/S/D | START`;

      const newMsg = await sock.sendImage(session.chatId, buffer, caption);
      if (newMsg) {
        restarted.messageKey = newMsg.key;
      }
      return;
    }

    await SnakeGameService.step(session, dir);
    const buffer = SnakeGameService.render(session);

    // Deleta o frame anterior para manter o chat sempre limpo
    if (session.messageKey) {
      sock.deleteMessage(session.chatId, session.messageKey).catch(() => {});
    }

    const caption = session.gameOver
      ? `💥 *GAME OVER — COBRINHA* 🐍\n\n` +
        `👤 Jogador: *@${session.userNumber}*\n` +
        `🏆 Pontuação Final: *${session.score}* pts\n` +
        `⭐ Recorde: *${session.highScore}* pts\n` +
        (session.score > 0
          ? `🎁 Recompensa: *+${Math.min(session.score * 2, 200)} XP* adicionados ao seu perfil!\n\n`
          : '\n') +
        `🕹️ Envie *START* ou *!snake* para jogar novamente!`
      : `🕹️ *MASTER BOT ARCADE — COBRINHA* 🐍\n\n` +
        `👤 Jogador: *@${session.userNumber}*\n` +
        `📊 Pontuação: *${session.score}* | Recorde: *${session.highScore}*\n\n` +
        `🎮 *Controles:* Reaja ⬆️⬇️⬅️➡️ ou envie W/A/S/D | START`;

    const newMsg = await sock.sendImage(session.chatId, buffer, caption);
    if (newMsg) {
      session.messageKey = newMsg.key;
    }
  } catch (err) {
    console.error('[SNAKE] Erro ao processar movimento:', err);
  }
}

