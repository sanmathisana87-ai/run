import { sound } from './audio.js';
import { WorkshopEnvironment } from './environment.js';
import { LEVELS } from './levels.js';
import { ParticleSystem } from './particles.js';
import { Player } from './player.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const STATE = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
};

class Game {
  constructor() {
    this.state = STATE.MENU;
    this.levelIndex = 0;
    this.score = 0;
    this.dropletsCollected = 0;
    this.combo = 0;
    this.timeLeft = 60;
    this.maxTime = 60;
    this.shakeTime = 0;
    this.globalTime = 0;

    this.particles = new ParticleSystem();
    this.environment = new WorkshopEnvironment();
    this.player = new Player(80, 400);
    this.camera = { x: 0, y: 0 };

    this.keys = {};
    this.justPressed = {};
    this.bindInput();

    this.loadLevel(0);
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys[e.code]) {
        this.justPressed[e.code] = true;
      }
      this.keys[e.code] = true;

      if (e.code === 'KeyM') {
        sound.toggleMute();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.state === STATE.PLAYING) this.state = STATE.PAUSED;
        else if (this.state === STATE.PAUSED) this.state = STATE.PLAYING;
      }
      if (e.code === 'KeyR' && (this.state === STATE.PLAYING || this.state === STATE.GAME_OVER)) {
        this.loadLevel(this.levelIndex);
        this.state = STATE.PLAYING;
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        if (this.state === STATE.MENU) {
          sound.init();
          this.score = 0;
          this.loadLevel(0);
          this.state = STATE.PLAYING;
        } else if (this.state === STATE.LEVEL_COMPLETE) {
          if (this.levelIndex + 1 < LEVELS.length) {
            this.loadLevel(this.levelIndex + 1);
            this.state = STATE.PLAYING;
          } else {
            this.state = STATE.VICTORY;
          }
        } else if (this.state === STATE.GAME_OVER || this.state === STATE.VICTORY) {
          this.score = 0;
          this.loadLevel(0);
          this.state = STATE.PLAYING;
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (this.state !== STATE.PLAYING) return;
      sound.init();
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const worldX = (e.clientX - rect.left) * scaleX + this.camera.x;
      const worldY = (e.clientY - rect.top) * scaleY + this.camera.y;
      this.interactAt(worldX, worldY);
    });
  }

  interactAt(wx, wy) {
    // Pluck vibrating strings or toggle moving fret bridges
    for (const plat of this.level.platforms) {
      if (plat.type === 'string') {
        if (wx >= plat.x - 10 && wx <= plat.x + plat.w + 10 && Math.abs(wy - plat.y) <= 22) {
          plat.vibrate = 1.0;
          sound.playStringBounce(plat.noteIndex ?? 4);
          this.particles.emitRing(wx, plat.y, '#f2c166', 48);
          this.particles.emit(wx, plat.y, 8, { color: '#f2c166', speedMin: 30, speedMax: 110 });
          return;
        }
      } else if (plat.type === 'moving') {
        if (wx >= plat.x && wx <= plat.x + plat.w && wy >= plat.y - 8 && wy <= plat.y + plat.h + 8) {
          plat.vx = -plat.vx;
          sound.playPluck(1, 0.25, 0.14);
          this.particles.emitRing(wx, plat.y + plat.h / 2, '#6be4ff', 36);
          return;
        }
      } else if (plat.type === 'fret') {
        if (wx >= plat.x && wx <= plat.x + plat.w && wy >= plat.y - 8 && wy <= plat.y + plat.h + 8) {
          plat.siphonMode = (plat.siphonMode + 1) % 3;
          sound.playPluck(plat.siphonMode + 2, 0.3, 0.16);
          const ringColor = plat.siphonMode === 1 ? '#f2c166' : plat.siphonMode === 2 ? '#ff8a65' : '#6be4ff';
          this.particles.emitRing(wx, plat.y + plat.h / 2, ringColor, 42);
          return;
        }
      }
    }

    // Tap glass vessels for a resonant chime
    if (this.level.props) {
      for (const prop of this.level.props) {
        if (prop.type === 'vessel') {
          const w = prop.w || 26;
          const h = prop.h || 38;
          if (wx >= prop.x - 6 && wx <= prop.x + w + 6 && wy >= prop.y - 6 && wy <= prop.y + h + 6) {
            // Cycle drip rate: Slow (0.025) -> Medium (0.06) -> Fast (0.12)
            if (prop.dripRate < 0.04) prop.dripRate = 0.06;
            else if (prop.dripRate < 0.09) prop.dripRate = 0.12;
            else prop.dripRate = 0.025;
            prop.fill = Math.min(1.0, prop.fill + 0.2);
            sound.playDroplet(Math.round(prop.dripRate * 40));
            this.particles.emit(prop.x + w / 2, prop.y + h / 2, 10, { color: '#6be4ff' });
            return;
          }
        }
      }
    }
  }

  loadLevel(index) {
    this.levelIndex = index;
    const template = LEVELS[index];
    // Deep clone mutable level objects
    this.level = {
      ...template,
      platforms: template.platforms.map((p) => ({
        ...p,
        vx: p.type === 'moving' ? p.speed : 0,
        vibrate: 0,
        siphonMode: p.type === 'fret' ? 0 : undefined, // 0: normal, 1: restricted (0.5x), 2: boosted (2x)
      })),
      droplets: template.droplets.map((d) => ({ ...d, collected: false })),
      checkpoints: template.checkpoints.map((c) => ({ ...c, active: false })),
      props: (template.props || []).map((p) =>
        p.type === 'vessel'
          ? { ...p, fill: p.fill ?? 0.85, dripRate: p.dripRate ?? 0.04, dripTimer: 0 }
          : { ...p }
      ),
    };

    this.timeLeft = template.timeLimit;
    this.maxTime = template.timeLimit;
    this.dropletsCollected = 0;
    this.combo = 0;
    this.player = new Player(template.spawn.x, template.spawn.y);
    this.particles = new ParticleSystem();
    this.camera.x = 0;
    this.camera.y = 0;
  }

  getInput() {
    return {
      left: this.keys['KeyA'] || this.keys['ArrowLeft'],
      right: this.keys['KeyD'] || this.keys['ArrowRight'],
      jumpHeld: this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['Space'],
      jumpPressed: this.justPressed['KeyW'] || this.justPressed['ArrowUp'] || this.justPressed['Space'],
      dashPressed: this.justPressed['ShiftLeft'] || this.justPressed['ShiftRight'] || this.justPressed['KeyX'],
    };
  }

  loop(now) {
    const dt = Math.min(0.033, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.globalTime += dt;

    if (this.state === STATE.PLAYING) {
      this.update(dt);
    }
    this.render();
    this.justPressed = {};
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    if (this.shakeTime > 0) this.shakeTime -= dt;
    this.environment.update(dt);

    // Clepsydra water-clock countdown (modulated by active fret siphon controls)
    const flowMultiplier = this.getSiphonFlowMultiplier();
    this.timeLeft -= dt * (flowMultiplier < 1 ? 0.85 : flowMultiplier > 1 ? 1.15 : 1);
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      sound.playHit();
      this.state = STATE.GAME_OVER;
      return;
    }

    // Update moving platforms & string vibrations
    for (const plat of this.level.platforms) {
      if (plat.type === 'moving') {
        plat.x += plat.vx * dt;
        if (plat.x >= plat.endX) {
          plat.x = plat.endX;
          plat.vx = -plat.speed;
        } else if (plat.x <= plat.startX) {
          plat.x = plat.startX;
          plat.vx = plat.speed;
        }
      }
      if (plat.vibrate > 0) {
        plat.vibrate = Math.max(0, plat.vibrate - dt * 2.5);
      }
    }

    const input = this.getInput();
    this.player.update(dt, input, this.level, this.particles);
    this.particles.update(dt);

    // Update Clepsydra water vessels (continuously changing water levels & drips)
    if (this.level.props) {
      for (const prop of this.level.props) {
        if (prop.type === 'vessel') {
          prop.fill -= prop.dripRate * flowMultiplier * dt;
          if (prop.fill <= 0.05) {
            prop.fill = 1.0; // Auto-refill cycle
          }
          prop.dripTimer += dt * (prop.dripRate * flowMultiplier * 25);
          if (prop.dripTimer >= 1) {
            prop.dripTimer = 0;
            const w = prop.w || 26;
            const h = prop.h || 38;
            this.particles.emit(prop.x + w / 2, prop.y + h + 2, 1, {
              color: '#6be4ff',
              speedMin: 10,
              speedMax: 30,
              sizeMin: 2,
              sizeMax: 3,
              gravity: 300,
              angleMin: Math.PI * 0.4,
              angleMax: Math.PI * 0.6,
            });
          }
        }
      }
    }

    // Fall out of bounds
    if (this.player.y > this.level.height + 60) {
      this.respawnPlayer();
    }

    // Hazards
    for (const h of this.level.hazards) {
      if (this.player.invulnTimer <= 0 && this.player.intersects(h)) {
        this.respawnPlayer();
        break;
      }
    }

    // Checkpoints (Tuning Pegs)
    for (const cp of this.level.checkpoints) {
      if (!cp.active && Math.hypot(this.player.x - cp.x, this.player.y - cp.y) < 42) {
        cp.active = true;
        this.player.spawnX = cp.x;
        this.player.spawnY = cp.y - 10;
        sound.playPluck(5, 0.4, 0.18);
        this.particles.emitRing(cp.x + 12, cp.y + 12, '#6be4ff', 42);
      }
    }

    // Droplets
    for (const d of this.level.droplets) {
      if (d.collected) continue;
      const dx = this.player.x + this.player.w / 2 - d.x;
      const dy = this.player.y + this.player.h / 2 - d.y;
      if (Math.hypot(dx, dy) < 26) {
        d.collected = true;
        this.dropletsCollected++;
        this.combo++;
        this.score += 100 + this.combo * 25;
        this.timeLeft = Math.min(this.maxTime, this.timeLeft + 4.5);
        sound.playDroplet(this.combo);
        this.particles.emit(d.x, d.y, 12, { color: '#6be4ff', speedMin: 30, speedMax: 120 });
      }
    }

    // Goal (Grand Clepsydra)
    if (this.player.intersects(this.level.goal)) {
      this.score += Math.round(this.timeLeft * 20);
      sound.playLevelComplete();
      this.state = STATE.LEVEL_COMPLETE;
    }

    // Smooth camera follow
    const targetCamX = Math.max(
      0,
      Math.min(this.level.width - canvas.width, this.player.x + this.player.w / 2 - canvas.width * 0.42)
    );
    const targetCamY = Math.max(
      0,
      Math.min(this.level.height - canvas.height, this.player.y + this.player.h / 2 - canvas.height * 0.55)
    );
    this.camera.x += (targetCamX - this.camera.x) * Math.min(1, dt * 8);
    this.camera.y += (targetCamY - this.camera.y) * Math.min(1, dt * 8);
  }

  getSiphonFlowMultiplier() {
    let mult = 1.0;
    for (const p of this.level.platforms) {
      if (p.type === 'fret') {
        if (p.siphonMode === 1) mult *= 0.5;
        else if (p.siphonMode === 2) mult *= 2.0;
      }
    }
    return mult;
  }

  respawnPlayer() {
    sound.playHit();
    this.shakeTime = 0.22;
    this.combo = 0;
    this.timeLeft = Math.max(0, this.timeLeft - 4);
    this.particles.emit(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, 16, {
      color: '#ff6b6b',
    });
    this.player.reset();
    this.player.invulnTimer = 1.1;
    if (this.timeLeft <= 0) {
      this.state = STATE.GAME_OVER;
    }
  }

  render() {
    // Atmospheric acoustic workshop backdrop
    this.environment.drawBackdrop(ctx, canvas.width, canvas.height, this.camera.x, this.globalTime);

    ctx.save();
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      sx = (Math.random() - 0.5) * 8;
      sy = (Math.random() - 0.5) * 8;
    }
    ctx.translate(-Math.round(this.camera.x + sx), -Math.round(this.camera.y + sy));

    this.drawLevel();
    this.player.draw(ctx);
    this.particles.draw(ctx);

    ctx.restore();

    this.drawHUD();

    if (this.state === STATE.MENU) {
      this.drawOverlay(
        'SOUNDBOARD FRET CLEPSYDRA',
        'A musical-horological 2D platformer',
        'Press ENTER or SPACE to Start'
      );
    } else if (this.state === STATE.PAUSED) {
      this.drawOverlay('PAUSED', 'Take a breath between measures', 'Press P or ESC to Resume');
    } else if (this.state === STATE.LEVEL_COMPLETE) {
      const isLast = this.levelIndex + 1 >= LEVELS.length;
      this.drawOverlay(
        'MEASURE COMPLETE',
        `Score: ${this.score}  •  Droplets: ${this.dropletsCollected}/${this.level.droplets.length}`,
        isLast ? 'Press ENTER for Finale' : 'Press ENTER for Next Level'
      );
    } else if (this.state === STATE.GAME_OVER) {
      this.drawOverlay('THE CLEPSYDRA RAN DRY', `Final Score: ${this.score}`, 'Press ENTER or R to Retry');
    } else if (this.state === STATE.VICTORY) {
      this.drawOverlay(
        'HARMONY RESTORED!',
        `You mastered all 3 movements! Final Score: ${this.score}`,
        'Press ENTER to Play Again'
      );
    }
  }

  drawLevel() {
    // Workshop props (benches, glass vessels, brass gates)
    if (this.level.props) {
      for (const prop of this.level.props) {
        this.environment.drawProp(ctx, prop, this.globalTime);
      }
    }

    // Platforms
    for (const p of this.level.platforms) {
      if (p.type === 'string') {
        const amp = p.vibrate * 7;
        ctx.strokeStyle = '#f2c166';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        const midX = p.x + p.w / 2;
        const offset = Math.sin(this.globalTime * 48) * amp;
        ctx.quadraticCurveTo(midX, p.y + offset, p.x + p.w, p.y);
        ctx.stroke();

        // String pegs
        ctx.fillStyle = '#c89b54';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.arc(p.x + p.w, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (p.type === 'fret' || p.type === 'moving') {
        ctx.fillStyle = p.type === 'moving' ? '#4f6d7a' : '#7a5c38';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#e2b46b';
        ctx.fillRect(p.x, p.y, p.w, 4);
        // Fretwire notches
        ctx.fillStyle = 'rgba(255, 240, 210, 0.25)';
        for (let fx = p.x + 16; fx < p.x + p.w - 8; fx += 28) {
          ctx.fillRect(fx, p.y + 4, 2, p.h - 4);
        }
        // Siphon fret-control indicator pin
        if (p.type === 'fret') {
          const pinColor = p.siphonMode === 1 ? '#f2c166' : p.siphonMode === 2 ? '#ff8a65' : '#6be4ff';
          ctx.fillStyle = pinColor;
          ctx.beginPath();
          ctx.arc(p.x + p.w / 2, p.y + p.h / 2 + 2, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Spruce wood soundboard
        ctx.fillStyle = '#4a3222';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#8b5e3c';
        ctx.fillRect(p.x, p.y, p.w, 6);
      }
    }

    // Hazards (Dissonant brass spikes)
    ctx.fillStyle = '#e05a47';
    for (const h of this.level.hazards) {
      const spikes = Math.floor(h.w / 12);
      for (let i = 0; i < spikes; i++) {
        const sx = h.x + i * 12;
        ctx.beginPath();
        ctx.moveTo(sx, h.y + h.h);
        ctx.lineTo(sx + 6, h.y);
        ctx.lineTo(sx + 12, h.y + h.h);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Checkpoints (Tuning Pegs)
    for (const cp of this.level.checkpoints) {
      ctx.fillStyle = cp.active ? '#6be4ff' : '#8a7968';
      ctx.fillRect(cp.x + 10, cp.y, 4, 44);
      ctx.beginPath();
      ctx.arc(cp.x + 12, cp.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Droplets
    for (const d of this.level.droplets) {
      if (d.collected) continue;
      const bob = Math.sin(this.globalTime * 4 + d.x * 0.05) * 4;
      ctx.fillStyle = '#6be4ff';
      ctx.beginPath();
      ctx.arc(d.x, d.y + bob, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(d.x - 2, d.y + bob - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Goal (Grand Clepsydra)
    const g = this.level.goal;
    ctx.save();
    ctx.translate(g.x + g.w / 2, g.y + g.h / 2);
    ctx.strokeStyle = '#f2c166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, -26);
    ctx.lineTo(16, -26);
    ctx.lineTo(4, 0);
    ctx.lineTo(16, 26);
    ctx.lineTo(-16, 26);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = 'rgba(107, 228, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(0, 12, 8 + Math.sin(this.globalTime * 5) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawHUD() {
    ctx.fillStyle = 'rgba(18, 14, 11, 0.72)';
    ctx.fillRect(14, 12, 300, 56);
    ctx.strokeStyle = '#5a432c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(14, 12, 300, 56);

    ctx.fillStyle = '#e8dcc8';
    ctx.font = 'bold 14px Segoe UI, sans-serif';
    ctx.fillText(this.level.name, 26, 32);

    ctx.fillStyle = '#b8a68e';
    ctx.font = '13px Segoe UI, sans-serif';
    ctx.fillText(
      `Score: ${this.score}   •   Droplets: ${this.dropletsCollected}/${this.level.droplets.length}`,
      26,
      54
    );

    // Clepsydra Water-Clock Gauge
    const barW = 210;
    const barX = canvas.width - barW - 20;
    const barY = 20;
    const ratio = Math.max(0, Math.min(1, this.timeLeft / this.maxTime));

    ctx.fillStyle = 'rgba(18, 14, 11, 0.75)';
    ctx.fillRect(barX - 8, barY - 8, barW + 16, 42);
    ctx.strokeStyle = '#5a432c';
    ctx.strokeRect(barX - 8, barY - 8, barW + 16, 42);

    ctx.fillStyle = '#2a221c';
    ctx.fillRect(barX, barY + 12, barW, 12);

    ctx.fillStyle = ratio < 0.25 ? '#ff6b6b' : '#6be4ff';
    ctx.fillRect(barX, barY + 12, barW * ratio, 12);

    ctx.fillStyle = '#e8dcc8';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.fillText(`CLEPSYDRA: ${this.timeLeft.toFixed(1)}s`, barX, barY + 6);
  }

  drawOverlay(title, subtitle, prompt) {
    ctx.fillStyle = 'rgba(10, 8, 6, 0.78)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c166';
    ctx.font = 'bold 38px Segoe UI, sans-serif';
    ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 36);

    ctx.fillStyle = '#e8dcc8';
    ctx.font = '18px Segoe UI, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 8);

    ctx.fillStyle = '#6be4ff';
    ctx.font = 'bold 16px Segoe UI, sans-serif';
    ctx.fillText(prompt, canvas.width / 2, canvas.height / 2 + 54);
    ctx.textAlign = 'left';
  }
}

new Game();
