export class Fighter {
  constructor({ id, name, color, x, groundY, facing }) {
    this.id = id;
    this.name = name;
    this.color = color;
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
    this.attack = null; // { kind, timer, duration, hitDone, damage, range, knockback }
    this.hitstun = 0;
    this.dashCooldown = 0;
    this.invuln = 0;
    this.walkPhase = 0;
    this.scarf = Array.from({ length: 6 }, (_, i) => ({ x: x - facing * i * 7, y: groundY - 76 }));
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
    this.hitstun = 0;
    this.dashCooldown = 0;
    this.invuln = 0;
    this.scarf = Array.from({ length: 6 }, (_, i) => ({ x: x - facing * i * 7, y: this.groundY - 76 }));
  }

  get grounded() {
    return this.y >= this.groundY - 0.5;
  }

  tryJump() {
    if (this.grounded && this.hitstun <= 0) {
      this.vy = -640;
      return true;
    }
    return false;
  }

  tryDash(dir, audio) {
    if (this.dashCooldown > 0 || this.hitstun > 0 || this.stamina < 20) return false;
    this.stamina -= 20;
    this.dashCooldown = 0.55;
    this.invuln = 0.22;
    this.vx = (dir || this.facing) * 660;
    this.attack = null;
    audio.swing(false);
    return true;
  }

  tryAttack(kind, audio) {
    if (this.attack || this.hitstun > 0) return false;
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

  update(dt, boundsMin, boundsMax) {
    this.stamina = Math.min(this.maxStamina, this.stamina + 18 * dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hitstun = Math.max(0, this.hitstun - dt);

    if (this.attack) {
      this.attack.timer += dt;
      if (this.attack.timer >= this.attack.duration) this.attack = null;
    }

    // Gravity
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

    // Scarf physics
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

  draw(ctx) {
    ctx.save();

    // Scarf
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    this.scarf.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    const hipY = this.y - 38;
    const shoulderY = this.y - 74;
    const headY = this.y - 92;
    const stride = this.grounded ? Math.sin(this.walkPhase) * 16 : 10;

    ctx.strokeStyle = this.hitstun > 0 ? '#ffffff' : '#e2e8f0';
    ctx.lineWidth = 5;

    // Legs
    ctx.beginPath();
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x - stride, this.y);
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x + stride, this.y);
    ctx.stroke();

    // Torso
    ctx.beginPath();
    ctx.moveTo(this.x, hipY);
    ctx.lineTo(this.x, shoulderY);
    ctx.stroke();

    // Arms & Attack
    const reach = this.attack
      ? Math.sin((this.attack.timer / this.attack.duration) * Math.PI) * (this.attack.kind === 'heavy' ? 58 : 42)
      : 18;
    const handX = this.x + this.facing * (14 + reach);
    const handY = shoulderY + (this.attack?.kind === 'heavy' ? -6 : 6);

    ctx.beginPath();
    ctx.moveTo(this.x, shoulderY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Block shield arc
    if (this.blocking) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x + this.facing * 20, hipY - 12, 26, -0.9, 0.9);
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = this.hitstun > 0 ? '#ffffff' : '#0f172a';
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(this.x, headY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
