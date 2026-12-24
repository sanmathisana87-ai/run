import { sound } from './audio.js';

export class Player {
  constructor(x, y) {
    this.w = 26;
    this.h = 36;
    this.spawnX = x;
    this.spawnY = y;
    this.reset(x, y);
  }

  reset(x = this.spawnX, y = this.spawnY) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.canDash = true;
    this.invulnTimer = 0;
    this.animTime = 0;
    this.trail = [];
  }

  update(dt, input, level, particles) {
    this.animTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;

    // Dash input
    if (input.dashPressed && this.canDash && this.dashCooldown <= 0 && this.dashTimer <= 0) {
      this.dashTimer = 0.16;
      this.dashCooldown = 0.45;
      this.canDash = false;
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0) || this.facing;
      this.facing = dir;
      this.vx = dir * 640;
      this.vy = 0;
      sound.playDash();
      particles.emit(this.x + this.w / 2, this.y + this.h / 2, 12, {
        color: '#6be4ff',
        speedMin: 40,
        speedMax: 160,
        gravity: 0,
      });
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.trail.push({ x: this.x, y: this.y, alpha: 0.7 });
    } else {
      // Horizontal movement
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0) this.facing = moveDir;

      const targetVx = moveDir * 290;
      const accel = this.onGround ? 2400 : 1650;
      if (this.vx < targetVx) {
        this.vx = Math.min(targetVx, this.vx + accel * dt);
      } else if (this.vx > targetVx) {
        this.vx = Math.max(targetVx, this.vx - accel * dt);
      }

      // Gravity
      this.vy += 1450 * dt;
      if (this.vy > 820) this.vy = 820;
    }

    // Coyote time & jump buffer
    if (this.onGround) {
      this.coyoteTimer = 0.11;
      this.canDash = true;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      this.jumpBuffer = 0.12;
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    // Execute jump
    if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
      this.vy = -545;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.dashTimer = 0;
      sound.playJump();
      particles.emit(this.x + this.w / 2, this.y + this.h, 7, {
        color: '#e8c488',
        speedMin: 20,
        speedMax: 90,
        angleMin: -Math.PI,
        angleMax: 0,
        gravity: 200,
      });
    }

    // Variable jump height
    if (!input.jumpHeld && this.vy < -200 && this.dashTimer <= 0) {
      this.vy *= Math.pow(0.45, dt * 10);
    }

    // Move & collide X
    this.x += this.vx * dt;
    this.x = Math.max(0, Math.min(level.width - this.w, this.x));
    for (const plat of level.platforms) {
      if (plat.type === 'string') continue; // Strings are one-way from above
      if (this.intersects(plat)) {
        if (this.vx > 0) {
          this.x = plat.x - this.w;
          this.vx = 0;
        } else if (this.vx < 0) {
          this.x = plat.x + plat.w;
          this.vx = 0;
        }
      }
    }

    // Move & collide Y
    const prevBottom = this.y + this.h;
    this.y += this.vy * dt;
    this.onGround = false;

    for (const plat of level.platforms) {
      if (plat.type === 'string') {
        // One-way vibrating string platform
        if (
          this.vy >= 0 &&
          prevBottom <= plat.y + 8 &&
          this.x + this.w > plat.x &&
          this.x < plat.x + plat.w &&
          this.y + this.h >= plat.y
        ) {
          this.y = plat.y - this.h;
          this.vy = -760; // Harmonic bounce!
          this.canDash = true;
          plat.vibrate = 1.0;
          sound.playStringBounce(plat.noteIndex ?? 4);
          particles.emitRing(this.x + this.w / 2, plat.y, '#f2c166', 54);
          particles.emit(this.x + this.w / 2, plat.y, 10, {
            color: '#f2c166',
            speedMin: 40,
            speedMax: 150,
            angleMin: -Math.PI,
            angleMax: 0,
          });
        }
        continue;
      }

      if (this.intersects(plat)) {
        if (this.vy > 0) {
          this.y = plat.y - this.h;
          this.vy = 0;
          this.onGround = true;
          if (plat.vx) {
            this.x += plat.vx * dt;
          }
        } else if (this.vy < 0) {
          this.y = plat.y + plat.h;
          this.vy = 0;
        }
      }
    }

    // Update dash trail
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].alpha -= dt * 4.5;
      if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
    }
  }

  intersects(rect) {
    return (
      this.x < rect.x + rect.w &&
      this.x + this.w > rect.x &&
      this.y < rect.y + rect.h &&
      this.y + this.h > rect.y
    );
  }

  draw(ctx) {
    // Dash trail
    for (const t of this.trail) {
      ctx.globalAlpha = t.alpha * 0.45;
      ctx.fillStyle = '#6be4ff';
      ctx.fillRect(t.x, t.y, this.w, this.h);
    }
    ctx.globalAlpha = 1;

    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }

    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;

    // Tuning-fork / Clepsydra sprite body
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle squash & stretch
    const stretch = this.onGround ? 1 : Math.max(0.86, Math.min(1.16, 1 - this.vy * 0.00025));
    ctx.scale(1 / stretch, stretch);

    // Cloak / body
    ctx.fillStyle = '#2d4a5e';
    ctx.beginPath();
    ctx.roundRect(-this.w / 2, -this.h / 2 + 6, this.w, this.h - 6, 7);
    ctx.fill();

    // Brass trim
    ctx.strokeStyle = '#e2b46b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing water-core chest
    ctx.fillStyle = '#6be4ff';
    ctx.beginPath();
    ctx.arc(0, 4, 5, 0, Math.PI * 2);
    ctx.fill();

    // Tuning-fork prongs on head
    ctx.fillStyle = '#e2b46b';
    ctx.fillRect(-8, -this.h / 2 - 4, 4, 11);
    ctx.fillRect(4, -this.h / 2 - 4, 4, 11);

    // Eyes
    const eyeOffset = this.facing * 4;
    ctx.fillStyle = '#fff8e7';
    ctx.beginPath();
    ctx.arc(eyeOffset - 3, -5, 2.5, 0, Math.PI * 2);
    ctx.arc(eyeOffset + 4, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
