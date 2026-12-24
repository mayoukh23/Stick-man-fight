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
    this.maxStamina = 100;
    this.stamina = 100;

    this.blocking = false;
    this.attack = null;
    this.specialState = null;
    this.specialCooldown = 0;
    this.hitstun = 0;
    this.dashCooldown = 0;
    this.invuln = 0;
    this.walkPhase = 0;
    this.scarf = Array.from({ length: 6 }, (_, i) => ({ x: x - facing * i * 7, y: groundY - 76 }));
  }

  setCharacter(characterId) {
    this.characterId = CHARACTERS[characterId] ? characterId : 'goku';
    this.charDef = CHARACTERS[this.characterId];
    this.color = this.charDef.accent;
  }

  reset(x, facing) {
    this.x = x;
    this.y = this.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.blocking = false;
    this.attack = null;
    this.specialState = null;
    this.specialCooldown = 0;
    this.hitstun = 0;
    this.dashCooldown = 0;
    this.invuln = 0;
    this.scarf = Array.from({ length: 6 }, (_, i) => ({ x: x - facing * i * 7, y: this.groundY - 76 }));
  }

  get grounded() {
    return this.y >= this.groundY - 0.5;
  }

  tryJump() {
    if (this.grounded && this.hitstun <= 0 && !this.specialState) {
      this.vy = -640;
      return true;
    }
    return false;
  }

  tryDash(dir, audio) {
    if (this.dashCooldown > 0 || this.hitstun > 0 || this.specialState || this.stamina < 20) return false;
    this.stamina -= 20;
    this.dashCooldown = 0.55;
    this.invuln = 0.22;
    this.vx = (dir || this.facing) * 660;
    this.attack = null;
    audio.swing(false);
    return true;
  }

  tryAttack(kind, audio) {
    if (this.attack || this.specialState || this.hitstun > 0) return false;
    const isHeavy = kind === 'heavy';
    const cost = isHeavy ? 22 : 10;
    if (this.stamina < cost) return false;
    this.stamina -= cost;
    this.attack = {
      kind,
      timer: 0,
      duration: isHeavy ? 0.36 : 0.22,
      hitDone: false,
      damage: isHeavy ? 18 : 9,
      range: isHeavy ? 88 : 72,
      knockback: isHeavy ? 420 : 210,
    };
    audio.swing(isHeavy);
    return true;
  }

  trySpecial(audio) {
    if (this.specialState || this.specialCooldown > 0 || this.hitstun > 0) return null;
    const cfg = this.charDef.special;
    if (this.stamina < cfg.cost) return null;
    this.stamina -= cfg.cost;
    this.specialCooldown = 1.35;
    this.attack = null;
    this.vx = -this.facing * 90;
    this.specialState = {
      name: cfg.name,
      type: cfg.type,
      timer: 0,
      duration: cfg.duration,
      fired: false,
      config: cfg,
    };
    audio.swing(true);
    return cfg;
  }

  update(dt, boundsMin, boundsMax) {
    this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt);
    this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hitstun = Math.max(0, this.hitstun - dt);

    if (this.attack) {
      this.attack.timer += dt;
      if (this.attack.timer >= this.attack.duration) this.attack = null;
    }

    if (this.specialState) {
      this.specialState.timer += dt;
      if (this.specialState.timer >= this.specialState.duration) this.specialState = null;
    }

    if (!this.grounded || this.vy < 0) {
      this.vy += 1680 * dt;
      this.y += this.vy * dt;
      if (this.y >= this.groundY) {
        this.y = this.groundY;
        this.vy = 0;
      }
    }

    this.x += this.vx * dt;
    this.vx *= Math.pow(0.0015, dt);
    this.x = Math.max(boundsMin, Math.min(boundsMax, this.x));

    if (this.grounded && Math.abs(this.vx) > 25) {
      this.walkPhase += dt * Math.abs(this.vx) * 0.05;
    }

    const anchorX = this.x - this.facing * 4;
    const anchorY = this.y - 74;
    this.scarf[0].x = anchorX;
    this.scarf[0].y = anchorY;
    for (let i = 1; i < this.scarf.length; i++) {
      const prev = this.scarf[i - 1];
      const cur = this.scarf[i];
      cur.x += (-this.facing * 55 - this.vx * 0.12) * dt;
      cur.y += 45 * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const seg = 8;
      cur.x = prev.x + (dx / dist) * seg;
      cur.y = prev.y + (dy / dist) * seg;
    }
  }

  drawHair(ctx, headY, energized) {
    ctx.save();
    const id = this.characterId;
    ctx.fillStyle = energized && (id === 'goku' || id === 'vegeta') ? this.charDef.ssjAura : this.charDef.hair;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;

    if (id === 'gojo') {
      ctx.beginPath();
      ctx.arc(this.x, headY - 4, 15, Math.PI, Math.PI * 2);
      ctx.lineTo(this.x + 17 * this.facing, headY + 2);
      ctx.lineTo(this.x + 8 * this.facing, headY - 7);
      ctx.lineTo(this.x, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 'naruto') {
      ctx.beginPath();
      ctx.moveTo(this.x - 16, headY - 2);
      ctx.lineTo(this.x - 8, headY - 20);
      ctx.lineTo(this.x, headY - 11);
      ctx.lineTo(this.x + 9, headY - 22);
      ctx.lineTo(this.x + 16, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(this.x - 14, headY - 8, 28, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(this.x - 6, headY - 8, 12, 6);
    } else {
      const lift = id === 'vegeta' ? 28 : 24;
      ctx.beginPath();
      ctx.moveTo(this.x - 18, headY - 2);
      ctx.lineTo(this.x - 11, headY - lift);
      ctx.lineTo(this.x - 2, headY - 12);
      ctx.lineTo(this.x + 4, headY - lift - 4);
      ctx.lineTo(this.x + 13, headY - lift + 2);
      ctx.lineTo(this.x + 19, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  draw(ctx) {
    ctx.save();
    const def = this.charDef;
    const energized = Boolean(this.specialState) || this.attack?.kind === 'heavy' || this.invuln > 0;

    if (energized) {
      const pulse = 1 + Math.sin(performance.now() * 0.024) * 0.08;
      const grad = ctx.createRadialGradient(this.x, this.y - 54, 8, this.x, this.y - 54, 72 * pulse);
      grad.addColorStop(0, `${def.aura}66`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - 54, 48 * pulse, 74 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = def.secondary;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    this.scarf.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    const hipY = this.y - 38;
    const shoulderY = this.y - 74;
    const headY = this.y - 92;
    const stride = this.grounded ? Math.sin(this.walkPhase) * 16 : 10;

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : def.accent;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x - stride, this.y);
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x + stride, this.y);
    ctx.stroke();

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : def.accent;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x, shoulderY);
    ctx.stroke();

    const reach = this.specialState
      ? 26
      : this.attack
        ? Math.sin((this.attack.timer / this.attack.duration) * Math.PI) * (this.attack.kind === 'heavy' ? 58 : 42)
        : 18;
    const handX = this.x + this.facing * (14 + reach);
    const handY = shoulderY + (this.specialState ? 4 : this.attack?.kind === 'heavy' ? -6 : 6);

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : '#fed7aa';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(this.x, shoulderY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    if (this.specialState) {
      ctx.fillStyle = def.special.color;
      ctx.beginPath();
      ctx.arc(handX + this.facing * 10, handY, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.blocking) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x + this.facing * 20, hipY - 12, 26, -0.9, 0.9);
      ctx.stroke();
    }

    ctx.fillStyle = this.hitstun > 0 ? '#ffffff' : '#fed7aa';
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(this.x, headY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (this.characterId === 'gojo') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(this.x - 12, headY - 4, 24, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(this.x + this.facing * 3 - 2, headY - 3, 5, 4);
    }

    this.drawHair(ctx, headY, energized);
    ctx.restore();
  }
}
