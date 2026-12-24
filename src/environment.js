// Atmospheric Acoustic Workshop Environment Renderer

export class WorkshopEnvironment {
  constructor() {
    // Floating workshop dust motes
    this.motes = Array.from({ length: 36 }, () => ({
      x: Math.random() * 1200,
      y: Math.random() * 600,
      r: 1 + Math.random() * 2,
      speedY: -6 - Math.random() * 10,
      drift: Math.random() * Math.PI * 2,
      alpha: 0.15 + Math.random() * 0.35,
    }));
  }

  update(dt) {
    for (const m of this.motes) {
      m.y += m.speedY * dt;
      m.x += Math.sin(m.drift + m.y * 0.02) * 8 * dt;
      if (m.y < -10) {
        m.y = 610;
        m.x = Math.random() * 1200;
      }
    }
  }

  drawBackdrop(ctx, canvasWidth, canvasHeight, cameraX, globalTime) {
    // Warm timber workshop wall gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    bgGrad.addColorStop(0, '#16100c');
    bgGrad.addColorStop(0.6, '#211711');
    bgGrad.addColorStop(1, '#120c09');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Parallax vertical timber beams
    const beamSpacing = 320;
    const parallaxX = -(cameraX * 0.25) % beamSpacing;
    ctx.fillStyle = 'rgba(42, 28, 19, 0.45)';
    for (let x = parallaxX - beamSpacing; x < canvasWidth + beamSpacing; x += beamSpacing) {
      ctx.fillRect(x, 0, 26, canvasHeight);
      ctx.fillStyle = 'rgba(226, 180, 107, 0.06)';
      ctx.fillRect(x + 24, 0, 2, canvasHeight);
      ctx.fillStyle = 'rgba(42, 28, 19, 0.45)';
    }

    // Subtle acoustic soundhole resonance rings in background
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 180, 107, 0.055)';
    ctx.lineWidth = 2.5;
    for (let r = 80; r <= 230; r += 50) {
      ctx.beginPath();
      ctx.arc(
        canvasWidth * 0.5,
        canvasHeight * 0.52,
        r + Math.sin(globalTime * 1.4) * 3.5,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
    ctx.restore();

    // Floating dust motes
    for (const m of this.motes) {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = '#f2c166';
      ctx.beginPath();
      ctx.arc((m.x - cameraX * 0.15 + 1200) % canvasWidth, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawProp(ctx, prop, globalTime) {
    if (prop.type === 'bench') {
      this.drawBench(ctx, prop);
    } else if (prop.type === 'vessel') {
      this.drawGlassVessel(ctx, prop, globalTime);
    } else if (prop.type === 'brass_gate') {
      this.drawBrassGate(ctx, prop, globalTime);
    }
  }

  drawBench(ctx, prop) {
    const { x, y, w = 120, h = 44 } = prop;
    // Bench legs
    ctx.fillStyle = '#362316';
    ctx.fillRect(x + 8, y + 10, 10, h - 10);
    ctx.fillRect(x + w - 18, y + 10, 10, h - 10);
    // Crossbar
    ctx.fillRect(x + 14, y + h - 14, w - 28, 6);
    // Tabletop
    ctx.fillStyle = '#5c3c26';
    ctx.fillRect(x, y, w, 12);
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(x, y, w, 3);
    // Brass corner brackets
    ctx.fillStyle = '#c89b54';
    ctx.fillRect(x, y, 6, 6);
    ctx.fillRect(x + w - 6, y, 6, 6);
  }

  drawGlassVessel(ctx, prop, globalTime) {
    const { x, y, w = 26, h = 38 } = prop;
    ctx.save();
    ctx.translate(x, y);

    // Glass body
    ctx.fillStyle = 'rgba(107, 228, 255, 0.14)';
    ctx.strokeStyle = 'rgba(200, 240, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(0, 8, w, h - 8, 8);
    ctx.fill();
    ctx.stroke();

    // Neck
    ctx.fillRect(w * 0.3, 0, w * 0.4, 8);
    ctx.strokeRect(w * 0.3, 0, w * 0.4, 8);

    // Glowing liquid inside (reflects live Clepsydra water level)
    const fill = prop.fill !== undefined ? prop.fill : 0.7;
    const maxLiquidH = h - 14;
    const liquidH = Math.max(2, maxLiquidH * fill);
    const liquidTop = h - 3 - liquidH;
    const wave = Math.sin(globalTime * 2.5 + x * 0.05) * 1.5;

    ctx.fillStyle = fill < 0.25 ? 'rgba(255, 130, 107, 0.5)' : 'rgba(107, 228, 255, 0.5)';
    ctx.beginPath();
    ctx.roundRect(3, liquidTop + wave, w - 6, Math.max(2, liquidH - wave), 4);
    ctx.fill();

    // Brass drip valve at bottom
    ctx.fillStyle = '#c89b54';
    ctx.fillRect(w * 0.38, h - 1, w * 0.24, 4);

    // Specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(4, 12, 3, h - 18);

    ctx.restore();
  }

  drawBrassGate(ctx, prop, globalTime) {
    const { x, y, w = 52, h = 74 } = prop;
    ctx.save();
    ctx.translate(x, y);

    // Outer brass pillars
    ctx.fillStyle = '#8c6632';
    ctx.fillRect(0, 12, 8, h - 12);
    ctx.fillRect(w - 8, 12, 8, h - 12);

    // Archway
    ctx.strokeStyle = '#e2b46b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, 18, w / 2 - 4, Math.PI, 0);
    ctx.stroke();

    // Decorative fret bars
    ctx.strokeStyle = 'rgba(226, 180, 107, 0.4)';
    ctx.lineWidth = 1.5;
    for (let bx = 16; bx < w - 12; bx += 10) {
      ctx.beginPath();
      ctx.moveTo(bx, 18);
      ctx.lineTo(bx, h);
      ctx.stroke();
    }

    // Glowing finial
    const glow = 0.6 + Math.sin(globalTime * 3) * 0.25;
    ctx.fillStyle = `rgba(107, 228, 255, ${glow})`;
    ctx.beginPath();
    ctx.arc(w / 2, -2, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
