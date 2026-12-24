import { CHARACTERS } from './characters.js';

export class Fighter {
  constructor({ id, name, characterId = 'goku', x, groundY, facing }) {
    this.id = id;
    this.name = name;
    this.setCharacter(characterId);
    this.x = x;
    this.groundY = groundY;
    this.y = groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.radius = 22;

    this.maxHp = 100;
    this.hp = 100;
    this.maxGuard = 100;
    this.guard = 100;
    this.maxSuper = 100;
    this.superMeter = 35;

    this.blocking = false;
    this.attack = null;
    this.cancelOpen = false;
    this.specialState = null;
    this.specialCooldown = 0;
    this.hitstun = 0;
    this.dashCooldown = 0;
    this.invuln = 0;
    this.walkPhase = 0;
    this.animTime = 0;
    this.squash = 0;
    this.trail = [];
    this.scarf = Array.from({ length: 7 }, (_, i) => ({ x: x - facing * i * 7, y: groundY - 76 }));
  }

  setCharacter(characterId) {
    this.characterId = CHARACTERS[characterId] ? characterId : 'goku';
    this.charDef = CHARACTERS[this.characterId];
    this.color = this.charDef.accent;
    this.trait = this.charDef.trait;
  }

  reset(x, facing) {
    this.x = x;
    this.y = this.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.guard = this.maxGuard;
    this.superMeter = Math.max(30, this.superMeter);
    this.blocking = false;
    this.attack = null;
    this.cancelOpen = false;
    this.specialState = null;
    this.specialCooldown = 0;
    this.hitstun = 0;
    this.dashCooldown = 0;
    this.invuln = 0;
    this.squash = 0;
    this.trail = [];
    this.scarf = Array.from({ length: 7 }, (_, i) => ({ x: x - facing * i * 7, y: this.groundY - 76 }));
  }

  get grounded() {
    return this.y >= this.groundY - 0.5;
  }

  tryJump(audio) {
    if (this.grounded && this.hitstun <= 0 && !this.specialState) {
      this.vy = -650;
      this.squash = -0.22;
      audio?.jump?.();
      return true;
    }
    return false;
  }

  tryDash(dir, audio) {
    if (this.dashCooldown > 0 || this.hitstun > 0 || this.specialState) return false;
    this.dashCooldown = 0.5;
    this.invuln = this.characterId === 'gojo' ? 0.3 : 0.22;
    this.vx = (dir || this.facing) * 700 * this.trait.speedMult;
    this.squash = -0.14;
    this.attack = null;
    this.cancelOpen = false;
    this.trail.push({ x: this.x, y: this.y, life: 0.22 });
    audio?.dash?.();
    return true;
  }

  tryAttack(kind, audio) {
    const canStart = !this.attack && !this.specialState && this.hitstun <= 0;
    const canCancel = this.cancelOpen && this.attack?.kind === 'light' && kind === 'heavy';
    if (!canStart && !canCancel) return false;

    const isHeavy = kind === 'heavy';
    this.squash = isHeavy ? 0.16 : 0.08;
    this.cancelOpen = false;
    this.attack = {
      kind,
      timer: 0,
      duration: isHeavy ? 0.36 : 0.21,
      hitDone: false,
      damage: isHeavy ? 18 : 9,
      range: isHeavy ? 92 : 76,
      knockback: isHeavy ? 430 : 215,
    };
    audio?.swing?.(isHeavy);
    return true;
  }

  trySpecial(audio) {
    const canCancel = this.cancelOpen && this.attack?.kind === 'light';
    if ((!canCancel && this.specialState) || this.specialCooldown > 0 || this.hitstun > 0) return null;
    const cfg = this.charDef.special;
    if (this.superMeter < cfg.cost) return null;

    this.superMeter = Math.max(0, this.superMeter - cfg.cost);
    this.specialCooldown = 1.25;
    this.attack = null;
    this.cancelOpen = false;
    this.vx = -this.facing * 110;
    this.squash = 0.18;
    this.specialState = {
      name: cfg.name,
      type: cfg.type,
      timer: 0,
      duration: cfg.duration,
      fired: false,
      config: cfg,
    };
    audio?.specialCharge?.();
    return cfg;
  }

  update(dt, boundsMin, boundsMax) {
    this.animTime += dt;
    if (!this.blocking) {
      this.guard = Math.min(this.maxGuard, this.guard + 22 * dt);
    }
    this.superMeter = Math.min(this.maxSuper, this.superMeter + 3.5 * this.trait.kiGainMult * dt);
    this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hitstun = Math.max(0, this.hitstun - dt);
    this.squash *= Math.pow(0.004, dt);

    if (this.attack) {
      this.attack.timer += dt;
      if (this.attack.timer >= this.attack.duration) {
        this.attack = null;
        this.cancelOpen = false;
      }
    }

    if (this.specialState) {
      this.specialState.timer += dt;
      if (this.specialState.timer >= this.specialState.duration) this.specialState = null;
    }

    if (this.dashCooldown > 0.34 && Math.random() < 0.65) {
      this.trail.push({ x: this.x, y: this.y, life: 0.18 });
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }

    const wasGrounded = this.grounded;
    if (!this.grounded || this.vy < 0) {
      this.vy += 1700 * dt;
      this.y += this.vy * dt;
      if (this.y >= this.groundY) {
        this.y = this.groundY;
        if (!wasGrounded) this.squash = 0.22;
        this.vy = 0;
      }
    }

    this.x += this.vx * dt;
    this.vx *= Math.pow(0.0015, dt);
    this.x = Math.max(boundsMin, Math.min(boundsMax, this.x));

    if (this.grounded && Math.abs(this.vx) > 25) {
      this.walkPhase += dt * Math.abs(this.vx) * 0.055;
    }

    const anchorX = this.x - this.facing * 5;
    const anchorY = this.y - 72;
    this.scarf[0].x = anchorX;
    this.scarf[0].y = anchorY;
    for (let i = 1; i < this.scarf.length; i++) {
      const prev = this.scarf[i - 1];
      const cur = this.scarf[i];
      cur.x += (-this.facing * 75 - this.vx * 0.14) * dt;
      cur.y += (42 + Math.sin(this.animTime * 11 + i) * 24) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const seg = 7.5;
      cur.x = prev.x + (dx / dist) * seg;
      cur.y = prev.y + (dy / dist) * seg;
    }
  }

  drawHair(ctx, headX, headY, energized) {
    ctx.save();
    const id = this.characterId;
    const f = this.facing;
    const ssj = energized && (id === 'goku' || id === 'vegeta');
    ctx.fillStyle = ssj ? this.charDef.ssjAura : this.charDef.hair;
    ctx.strokeStyle = ssj ? '#fef9c3' : '#090d16';
    ctx.lineWidth = 2.2;

    if (id === 'gojo') {
      ctx.beginPath();
      ctx.moveTo(headX - 14, headY - 2);
      ctx.lineTo(headX - 10, headY - 19);
      ctx.lineTo(headX, headY - 15);
      ctx.lineTo(headX + 10, headY - 21);
      ctx.lineTo(headX + 16 * f, headY - 2);
      ctx.lineTo(headX + 7 * f, headY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 'naruto') {
      ctx.beginPath();
      ctx.moveTo(headX - 16, headY - 2);
      ctx.lineTo(headX - 9, headY - 22);
      ctx.lineTo(headX - 1, headY - 12);
      ctx.lineTo(headX + 8, headY - 24);
      ctx.lineTo(headX + 16, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(headX - 14, headY - 8, 28, 6);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(headX + f * 2 - 6, headY - 8, 12, 6);
    } else {
      const lift = id === 'vegeta' ? 30 : 25;
      ctx.beginPath();
      ctx.moveTo(headX - 18, headY - 1);
      ctx.lineTo(headX - 12, headY - lift);
      ctx.lineTo(headX - 3, headY - 13);
      ctx.lineTo(headX + 5, headY - lift - 4);
      ctx.lineTo(headX + 14, headY - lift + 1);
      ctx.lineTo(headX + 20, headY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  draw(ctx) {
    ctx.save();
    const def = this.charDef;
    const f = this.facing;
    const energized = Boolean(this.specialState) || this.attack?.kind === 'heavy' || this.invuln > 0;

    // Dash afterimages
    for (const tr of this.trail) {
      ctx.save();
      ctx.globalAlpha = (tr.life / 0.22) * 0.35;
      ctx.fillStyle = def.aura;
      ctx.beginPath();
      ctx.ellipse(tr.x, tr.y - 54, 15, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ground ring marker for overlap readability
    ctx.strokeStyle = this.id === 'p1' ? 'rgba(249, 115, 22, 0.55)' : 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(this.x, this.groundY + 3, 28, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ground shadow
    const heightRatio = Math.max(0.25, 1 - (this.groundY - this.y) / 220);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(this.x, this.groundY + 3, 24 * heightRatio, 5 * heightRatio, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ki aura
    if (energized) {
      const pulse = 1 + Math.sin(this.animTime * 22) * 0.1;
      const grad = ctx.createRadialGradient(this.x, this.y - 54, 8, this.x, this.y - 54, 78 * pulse);
      grad.addColorStop(0, `${def.aura}77`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - 54, 50 * pulse, 76 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sash / scarf
    ctx.strokeStyle = def.secondary;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    this.scarf.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    const lean = this.hitstun > 0 ? -f * 0.32 : this.specialState ? -f * 0.14 : f * (this.vx / 2200);
    const scaleX = 1 + this.squash * 0.65;
    const scaleY = 1 - this.squash * 0.55;
    const bob = this.grounded ? Math.sin(this.animTime * 7) * 2.5 : 0;

    ctx.translate(this.x, this.y);
    ctx.rotate(lean);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-this.x, -this.y);

    const hipY = this.y - 38 + bob;
    const shoulderY = this.y - 74 + bob;
    const headX = this.x + f * 3;
    const headY = this.y - 92 + bob;
    const stride = this.grounded ? Math.sin(this.walkPhase) * 18 : 11;

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : def.accent;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x - stride, this.y);
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x + stride, this.y);
    ctx.stroke();

    ctx.strokeStyle = this.characterId === 'gojo' ? '#0f172a' : def.secondary;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(this.x - stride * 0.72, this.y - 10);
    ctx.lineTo(this.x - stride - f * 4, this.y);
    ctx.moveTo(this.x + stride * 0.72, this.y - 10);
    ctx.lineTo(this.x + stride - f * 4, this.y);
    ctx.stroke();

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : def.accent;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x + f * 2, shoulderY);
    ctx.stroke();

    ctx.strokeStyle = def.secondary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(this.x - 8, hipY + 2);
    ctx.lineTo(this.x + 8, hipY + 2);
    ctx.stroke();

    const atkProg = this.attack ? this.attack.timer / this.attack.duration : 0;
    const reach = this.specialState
      ? 28
      : this.attack
        ? Math.sin(atkProg * Math.PI) * (this.attack.kind === 'heavy' ? 62 : 44)
        : 18;
    const handX = this.x + f * (14 + reach);
    const handY = shoulderY + (this.specialState ? 2 : this.attack?.kind === 'heavy' ? -8 : 6);

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : '#fed7aa';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(this.x, shoulderY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.fillStyle = def.secondary;
    ctx.beginPath();
    ctx.arc(handX - f * 4, handY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (this.attack && atkProg > 0.25 && atkProg < 0.78) {
      ctx.strokeStyle = this.attack.kind === 'heavy' ? '#fde047' : def.aura;
      ctx.lineWidth = this.attack.kind === 'heavy' ? 5 : 3;
      ctx.beginPath();
      ctx.arc(this.x + f * 24, shoulderY + 4, 24, -0.7, 0.7);
      ctx.stroke();
    }

    if (this.specialState) {
      const r = 14 + Math.sin(this.animTime * 35) * 4;
      ctx.fillStyle = def.special.color;
      ctx.beginPath();
      ctx.arc(handX + f * 12, handY, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.blocking) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(this.x + f * 22, hipY - 12, 28, -0.85, 0.85);
      ctx.stroke();
    }

    ctx.fillStyle = this.hitstun > 0 ? '#ffffff' : '#fed7aa';
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(headX, headY, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (this.characterId === 'gojo') {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(headX - 12, headY - 4, 24, 6.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(headX + f * 4 - 2, headY - 3, 5, 4);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(headX + f * 5, headY - 2, 4, 3);
    }

    this.drawHair(ctx, headX, headY, energized);
    ctx.restore();
  }
}
