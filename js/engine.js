import { Fighter } from './fighter.js';

export class GameEngine {
  constructor(canvas, controls, audio, onHudUpdate, onMatchEnd) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.controls = controls;
    this.audio = audio;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.width = canvas.width;
    this.height = canvas.height;
    this.groundY = this.height - 76;

    this.p1 = new Fighter({ id: 'p1', name: 'P1 · CRIMSON', color: '#ef4444', x: 260, groundY: this.groundY, facing: 1 });
    this.p2 = new Fighter({ id: 'p2', name: 'AI · COBALT', color: '#3b82f6', x: 700, groundY: this.groundY, facing: -1 });

    this.mode = 'ai-easy';
    this.paused = false;
    this.running = false;

    this.round = 1;
    this.roundsToWin = 2;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = 60;
    this.hitstop = 0;
    this.shake = 0;
    this.particles = [];
    this.aiDecisionTimer = 0;
    this.aiIntent = { move: 0, block: false };
    this.lastTime = 0;
  }

  setMode(mode) {
    this.mode = mode;
    this.p2.name = mode === '2p' ? 'P2 · COBALT' : `AI · ${mode.replace('ai-', '').toUpperCase()}`;
  }

  startMatch() {
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.round = 1;
    this.running = true;
    this.paused = false;
    this.resetRound();
  }

  resetRound() {
    this.roundTimer = 60;
    this.hitstop = 0;
    this.particles = [];
    this.p1.reset(260, 1);
    this.p2.reset(700, -1);
  }

  togglePause() {
    if (!this.running) return;
    this.paused = !this.paused;
  }

  spawnSparks(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        life: 0.25 + Math.random() * 0.2,
        color,
      });
    }
  }

  applyPlayerInput(dt) {
    const moveDir = (this.controls.isActive('p1Right') ? 1 : 0) - (this.controls.isActive('p1Left') ? 1 : 0);
    this.p1.blocking = this.controls.isActive('p1Block') && this.p1.grounded && !this.p1.attack;

    if (this.p1.hitstun <= 0 && !this.p1.blocking) {
      this.p1.vx += moveDir * 1950 * dt;
      if (Math.abs(this.p1.vx) > 310 && this.p1.dashCooldown <= 0.3) {
        this.p1.vx = Math.sign(this.p1.vx) * 310;
      }
    }

    if (this.controls.isActive('p1Jump')) this.p1.tryJump();
    if (this.controls.isActive('p1Dash')) this.p1.tryDash(moveDir || this.p1.facing, this.audio);
    if (this.controls.isActive('p1Light')) this.p1.tryAttack('light', this.audio);
    if (this.controls.isActive('p1Heavy')) this.p1.tryAttack('heavy', this.audio);

    if (this.mode === '2p') {
      const p2Dir = (this.controls.isActive('p2Right') ? 1 : 0) - (this.controls.isActive('p2Left') ? 1 : 0);
      this.p2.blocking = this.controls.isActive('p2Block') && this.p2.grounded && !this.p2.attack;
      if (this.p2.hitstun <= 0 && !this.p2.blocking) {
        this.p2.vx += p2Dir * 1950 * dt;
        if (Math.abs(this.p2.vx) > 310 && this.p2.dashCooldown <= 0.3) {
          this.p2.vx = Math.sign(this.p2.vx) * 310;
        }
      }
      if (this.controls.isActive('p2Jump')) this.p2.tryJump();
      if (this.controls.isActive('p2Dash')) this.p2.tryDash(p2Dir || this.p2.facing, this.audio);
      if (this.controls.isActive('p2Light')) this.p2.tryAttack('light', this.audio);
      if (this.controls.isActive('p2Heavy')) this.p2.tryAttack('heavy', this.audio);
    } else {
      this.updateAI(dt);
    }
  }

  updateAI(dt) {
    this.aiDecisionTimer -= dt;
    const dist = this.p1.x - this.p2.x;
    const absDist = Math.abs(dist);
    const cfg = {
      'ai-easy': { interval: 0.45, speed: 1200, heavyChance: 0.12, blockChance: 0.15 },
      'ai-med': { interval: 0.26, speed: 1650, heavyChance: 0.28, blockChance: 0.42 },
      'ai-hard': { interval: 0.14, speed: 2050, heavyChance: 0.36, blockChance: 0.68 },
    }[this.mode];

    if (this.aiDecisionTimer <= 0) {
      this.aiDecisionTimer = cfg.interval;
      this.aiIntent.move = absDist > 90 ? Math.sign(dist) : 0;
      this.aiIntent.block = Boolean(this.p1.attack) && Math.random() < cfg.blockChance;
      if (absDist < 84 && Math.random() < 0.72) {
        this.p2.tryAttack(Math.random() < cfg.heavyChance ? 'heavy' : 'light', this.audio);
      } else if (absDist > 260 && Math.random() < 0.25) {
        this.p2.tryDash(Math.sign(dist), this.audio);
      }
    }

    this.p2.blocking = this.aiIntent.block && this.p2.grounded && !this.p2.attack;
    if (this.p2.hitstun <= 0 && !this.p2.blocking) {
      this.p2.vx += this.aiIntent.move * cfg.speed * dt;
      if (Math.abs(this.p2.vx) > 290 && this.p2.dashCooldown <= 0.3) {
        this.p2.vx = Math.sign(this.p2.vx) * 290;
      }
    }
  }

  resolveCombat(attacker, defender) {
    const atk = attacker.attack;
    if (!atk || atk.hitDone) return;
    const activeStart = atk.duration * 0.28;
    const activeEnd = atk.duration * 0.72;
    if (atk.timer < activeStart || atk.timer > activeEnd) return;

    const dx = (defender.x - attacker.x) * attacker.facing;
    const dy = Math.abs(defender.y - attacker.y);
    if (dx >= -10 && dx <= atk.range && dy < 72 && defender.invuln <= 0) {
      atk.hitDone = true;
      const blocked = defender.blocking && defender.facing !== attacker.facing;
      if (blocked) {
        defender.hp = Math.max(0, defender.hp - atk.damage * 0.2);
        defender.vx = attacker.facing * atk.knockback * 0.45;
        this.audio.block();
        this.spawnSparks(defender.x, defender.y - 54, '#38bdf8', 7);
      } else {
        defender.hp = Math.max(0, defender.hp - atk.damage);
        defender.hitstun = atk.kind === 'heavy' ? 0.32 : 0.18;
        defender.vx = attacker.facing * atk.knockback;
        this.hitstop = atk.kind === 'heavy' ? 0.08 : 0.04;
        this.shake = atk.kind === 'heavy' ? 12 : 6;
        this.audio.hit(atk.kind === 'heavy');
        this.spawnSparks(defender.x, defender.y - 58, attacker.color, atk.kind === 'heavy' ? 16 : 9);
      }
    }
  }

  finishRound(winnerId) {
    this.audio.ko();
    if (winnerId === 'p1') this.p1Wins++;
    else if (winnerId === 'p2') this.p2Wins++;

    if (this.p1Wins >= this.roundsToWin || this.p2Wins >= this.roundsToWin) {
      this.running = false;
      this.onMatchEnd(this.p1Wins > this.p2Wins ? 'P1 · CRIMSON WINS!' : `${this.p2.name} WINS!`);
      return;
    }

    this.round++;
    this.resetRound();
  }

  step(timestamp) {
    if (!this.lastTime) this.lastTime = timestamp;
    const rawDt = Math.min(0.05, (timestamp - this.lastTime) / 1000);
    this.lastTime = timestamp;

    if (this.running && !this.paused) {
      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
      } else {
        this.roundTimer = Math.max(0, this.roundTimer - rawDt);
        this.applyPlayerInput(rawDt);

        if (!this.p1.attack && !this.p2.attack) {
          this.p1.facing = this.p2.x >= this.p1.x ? 1 : -1;
          this.p2.facing = this.p1.x >= this.p2.x ? 1 : -1;
        }

        this.p1.update(rawDt, 44, this.width - 44);
        this.p2.update(rawDt, 44, this.width - 44);
        this.resolveCombat(this.p1, this.p2);
        this.resolveCombat(this.p2, this.p1);

        if (this.p1.hp <= 0 || this.p2.hp <= 0 || this.roundTimer <= 0) {
          const winner =
            this.p1.hp === this.p2.hp ? null : this.p1.hp > this.p2.hp ? 'p1' : 'p2';
          this.finishRound(winner);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= rawDt;
        pt.x += pt.vx * rawDt;
        pt.y += pt.vy * rawDt;
        pt.vy += 680 * rawDt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }

    this.shake = Math.max(0, this.shake - rawDt * 38);
    this.render();
    this.onHudUpdate({
      p1Hp: this.p1.hp,
      p2Hp: this.p2.hp,
      p1Stamina: this.p1.stamina,
      p2Stamina: this.p2.stamina,
      p1Wins: this.p1Wins,
      p2Wins: this.p2Wins,
      round: this.round,
      timer: Math.ceil(this.roundTimer),
      p2Name: this.p2.name,
      mode: this.mode,
      paused: this.paused,
    });

    requestAnimationFrame((t) => this.step(t));
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // Arena backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, '#131b2e');
    grad.addColorStop(1, '#0b0f18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Dojo floor
    ctx.fillStyle = '#1d2638';
    ctx.fillRect(0, this.groundY, this.width, this.height - this.groundY);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, this.groundY);
    ctx.lineTo(this.width, this.groundY);
    ctx.stroke();

    this.p1.draw(ctx);
    this.p2.draw(ctx);

    for (const pt of this.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
    }

    ctx.restore();
  }
}
