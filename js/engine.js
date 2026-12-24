import { Fighter } from './fighter.js';

export class GameEngine {
  constructor(canvas, controls, audio, onHudUpdate, onMatchEnd) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.controls = controls;
    this.audio = audio;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.width = 960;
    this.height = 540;
    this.groundY = this.height - 76;

    this.p1 = new Fighter({ id: 'p1', name: 'P1 · GOKU', characterId: 'goku', x: 260, groundY: this.groundY, facing: 1 });
    this.p2 = new Fighter({ id: 'p2', name: 'AI · VEGETA', characterId: 'vegeta', x: 700, groundY: this.groundY, facing: -1 });

    this.mode = 'ai-easy';
    this.paused = false;
    this.running = false;
    this.phase = 'idle'; // 'idle' | 'intro' | 'play' | 'ko'
    this.phaseTimer = 0;

    this.round = 1;
    this.roundsToWin = 2;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = 60;
    this.hitstop = 0;
    this.shake = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.calloutText = '';
    this.calloutTimer = 0;

    this.particles = [];
    this.projectiles = [];
    this.popups = [];
    this.embers = Array.from({ length: 28 }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      s: 1.5 + Math.random() * 2.5,
      v: 18 + Math.random() * 28,
    }));

    this.aiDecisionTimer = 0;
    this.aiIntent = { move: 0, block: false };
    this.lastTime = 0;
    this.pendingWinner = null;

    this.resizeCanvas();
  }

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setMode(mode) {
    this.mode = mode;
    this.setCharacters(this.p1.characterId, this.p2.characterId);
  }

  setCharacters(p1Char, p2Char) {
    this.p1.setCharacter(p1Char);
    this.p2.setCharacter(p2Char);
    this.p1.name = `P1 · ${this.p1.charDef.label.toUpperCase()}`;
    this.p2.name =
      this.mode === '2p'
        ? `P2 · ${this.p2.charDef.label.toUpperCase()}`
        : `AI · ${this.p2.charDef.label.toUpperCase()}`;
  }

  showCallout(text, duration = 0.9) {
    this.calloutText = text;
    this.calloutTimer = duration;
  }

  spawnPopup(x, y, text, color = '#fde047') {
    this.popups.push({ x, y, text, color, vy: -52, life: 0.72, maxLife: 0.72 });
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
    this.comboCount = 0;
    this.comboTimer = 0;
    this.particles = [];
    this.projectiles = [];
    this.popups = [];
    this.pendingWinner = null;
    this.p1.reset(260, 1);
    this.p2.reset(700, -1);
    this.phase = 'intro';
    this.phaseTimer = 1.05;
    this.showCallout(`ROUND ${this.round}`, 0.95);
  }

  togglePause() {
    if (!this.running) return this.paused;
    this.paused = !this.paused;
    return this.paused;
  }

  spawnSparks(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 290;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        life: 0.24 + Math.random() * 0.22,
        color,
      });
    }
  }

  triggerSpecial(attacker, defender) {
    const cfg = attacker.trySpecial(this.audio);
    if (!cfg) return;

    const originX = attacker.x + attacker.facing * 38;
    const originY = attacker.y - 68;
    this.projectiles.push({
      id: `${attacker.id}-${performance.now()}-${Math.random()}`,
      owner: attacker,
      defender,
      type: cfg.type,
      x: originX,
      y: originY,
      vx: cfg.type === 'orb' ? attacker.facing * cfg.speed : 0,
      facing: attacker.facing,
      width: cfg.type === 'beam' ? cfg.width : cfg.radius * 2,
      radius: cfg.type === 'beam' ? cfg.width * 0.5 : cfg.radius,
      damage: cfg.damage,
      knockback: cfg.knockback,
      color: cfg.color,
      core: cfg.core,
      life: cfg.duration,
      maxLife: cfg.duration,
      hitDone: false,
    });
    this.audio.specialBlast?.();
    this.showCallout(`${cfg.name.toUpperCase()}!`, 0.65);
    this.shake = Math.max(this.shake, 9);
  }

  applyPlayerInput(dt) {
    const p1Spd = 1950 * this.p1.trait.speedMult;
    const moveDir = (this.controls.isActive('p1Right') ? 1 : 0) - (this.controls.isActive('p1Left') ? 1 : 0);
    this.p1.blocking = this.controls.isActive('p1Block') && this.p1.grounded && !this.p1.attack && !this.p1.specialState && this.p1.guard > 0;

    if (this.p1.hitstun <= 0 && !this.p1.blocking && !this.p1.specialState) {
      this.p1.vx += moveDir * p1Spd * dt;
      const cap = 310 * this.p1.trait.speedMult;
      if (Math.abs(this.p1.vx) > cap && this.p1.dashCooldown <= 0.3) {
        this.p1.vx = Math.sign(this.p1.vx) * cap;
      }
    }

    if (this.controls.isActive('p1Jump')) this.p1.tryJump(this.audio);
    if (this.controls.isActive('p1Dash')) this.p1.tryDash(moveDir || this.p1.facing, this.audio);
    if (this.controls.isActive('p1Light')) this.p1.tryAttack('light', this.audio);
    if (this.controls.isActive('p1Heavy')) this.p1.tryAttack('heavy', this.audio);
    if (this.controls.isActive('p1Special')) this.triggerSpecial(this.p1, this.p2);

    if (this.mode === '2p') {
      const p2Spd = 1950 * this.p2.trait.speedMult;
      const p2Dir = (this.controls.isActive('p2Right') ? 1 : 0) - (this.controls.isActive('p2Left') ? 1 : 0);
      this.p2.blocking = this.controls.isActive('p2Block') && this.p2.grounded && !this.p2.attack && !this.p2.specialState && this.p2.guard > 0;
      if (this.p2.hitstun <= 0 && !this.p2.blocking && !this.p2.specialState) {
        this.p2.vx += p2Dir * p2Spd * dt;
        const cap = 310 * this.p2.trait.speedMult;
        if (Math.abs(this.p2.vx) > cap && this.p2.dashCooldown <= 0.3) {
          this.p2.vx = Math.sign(this.p2.vx) * cap;
        }
      }
      if (this.controls.isActive('p2Jump')) this.p2.tryJump(this.audio);
      if (this.controls.isActive('p2Dash')) this.p2.tryDash(p2Dir || this.p2.facing, this.audio);
      if (this.controls.isActive('p2Light')) this.p2.tryAttack('light', this.audio);
      if (this.controls.isActive('p2Heavy')) this.p2.tryAttack('heavy', this.audio);
      if (this.controls.isActive('p2Special')) this.triggerSpecial(this.p2, this.p1);
    } else {
      this.updateAI(dt);
    }
  }

  updateAI(dt) {
    this.aiDecisionTimer -= dt;
    const dist = this.p1.x - this.p2.x;
    const absDist = Math.abs(dist);
    const cfg = {
      'ai-easy': { interval: 0.45, speed: 1200, heavyChance: 0.12, blockChance: 0.15, specialChance: 0.08 },
      'ai-med': { interval: 0.26, speed: 1650, heavyChance: 0.28, blockChance: 0.42, specialChance: 0.2 },
      'ai-hard': { interval: 0.14, speed: 2050, heavyChance: 0.36, blockChance: 0.68, specialChance: 0.35 },
    }[this.mode];

    if (this.aiDecisionTimer <= 0) {
      this.aiDecisionTimer = cfg.interval;
      this.aiIntent.move = absDist > 90 ? Math.sign(dist) : 0;
      this.aiIntent.block = Boolean(this.p1.attack || this.p1.specialState) && Math.random() < cfg.blockChance;

      if (absDist > 210 && this.p2.superMeter >= this.p2.charDef.special.cost && Math.random() < cfg.specialChance) {
        this.triggerSpecial(this.p2, this.p1);
      } else if (absDist < 84 && Math.random() < 0.72) {
        this.p2.tryAttack(Math.random() < cfg.heavyChance ? 'heavy' : 'light', this.audio);
      } else if (absDist > 260 && Math.random() < 0.25) {
        this.p2.tryDash(Math.sign(dist), this.audio);
      } else if (absDist < 180 && this.p2.grounded && Math.random() < 0.08) {
        this.p2.tryJump(this.audio);
      }
    }

    this.p2.blocking = this.aiIntent.block && this.p2.grounded && !this.p2.attack && !this.p2.specialState && this.p2.guard > 0;
    if (this.p2.hitstun <= 0 && !this.p2.blocking && !this.p2.specialState) {
      this.p2.vx += this.aiIntent.move * cfg.speed * this.p2.trait.speedMult * dt;
      if (Math.abs(this.p2.vx) > 290 && this.p2.dashCooldown <= 0.3) {
        this.p2.vx = Math.sign(this.p2.vx) * 290;
      }
    }
  }

  resolveCombat(attacker, defender) {
    const atk = attacker.attack;
    if (!atk || atk.hitDone) return;
    const activeStart = atk.duration * 0.26;
    const activeEnd = atk.duration * 0.74;
    if (atk.timer < activeStart || atk.timer > activeEnd) return;

    const dx = (defender.x - attacker.x) * attacker.facing;
    const dy = Math.abs(defender.y - attacker.y);
    if (dx >= -10 && dx <= atk.range && dy < 72 && defender.invuln <= 0) {
      atk.hitDone = true;
      attacker.cancelOpen = true;
      const blocked = defender.blocking && defender.facing !== attacker.facing;

      if (blocked) {
        const parryThreshold = 52 - (defender.trait.parryBonus || 0);
        if (atk.kind === 'heavy' && defender.guard >= parryThreshold && defender.attack === null) {
          attacker.hitstun = 0.28;
          attacker.vx = -attacker.facing * 280;
          defender.superMeter = Math.min(defender.maxSuper, defender.superMeter + 18);
          this.hitstop = 0.075;
          this.shake = 10;
          this.audio.parry?.();
          this.spawnSparks(defender.x, defender.y - 56, '#fde047', 12);
          this.spawnPopup(defender.x, defender.y - 110, 'PARRY!', '#fde047');
          return;
        }

        const chip = Math.round(atk.damage * 0.22);
        defender.hp = Math.max(0, defender.hp - chip);
        defender.guard = Math.max(0, defender.guard - (atk.kind === 'heavy' ? 24 : 10) * attacker.trait.guardBreakMult);
        defender.vx = attacker.facing * atk.knockback * 0.45;

        if (defender.guard <= 0) {
          defender.hitstun = 0.48;
          defender.blocking = false;
          this.audio.guardBreak?.();
          this.spawnSparks(defender.x, defender.y - 54, '#f87171', 16);
          this.spawnPopup(defender.x, defender.y - 110, 'BREAK!', '#f87171');
          this.shake = 12;
        } else {
          this.audio.block?.();
          this.spawnSparks(defender.x, defender.y - 54, '#38bdf8', 7);
        }
      } else {
        defender.hp = Math.max(0, defender.hp - atk.damage);
        defender.hitstun = atk.kind === 'heavy' ? 0.32 : 0.18;
        defender.vx = attacker.facing * atk.knockback;
        attacker.superMeter = Math.min(attacker.maxSuper, attacker.superMeter + (atk.kind === 'heavy' ? 14 : 9) * attacker.trait.kiGainMult);
        defender.superMeter = Math.min(defender.maxSuper, defender.superMeter + 6);
        this.hitstop = atk.kind === 'heavy' ? 0.08 : 0.04;
        this.shake = atk.kind === 'heavy' ? 12 : 6;
        this.audio.hit?.(atk.kind === 'heavy');
        this.spawnSparks(defender.x, defender.y - 58, attacker.color, atk.kind === 'heavy' ? 16 : 9);
        this.spawnPopup(defender.x, defender.y - 108, `-${atk.damage}`, atk.kind === 'heavy' ? '#fb923c' : '#f8fafc');
        if (attacker.id === 'p1') {
          this.comboCount += 1;
          this.comboTimer = 1.65;
        }
      }
    }
  }

  checkProjectileClashes() {
    if (this.projectiles.length < 2) return;
    for (let i = 0; i < this.projectiles.length; i++) {
      for (let j = i + 1; j < this.projectiles.length; j++) {
        const a = this.projectiles[i];
        const b = this.projectiles[j];
        if (a.owner === b.owner || a.hitDone || b.hitDone) continue;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < a.radius + b.radius + 16 || (a.type === 'beam' && b.type === 'beam')) {
          const midX = (a.x + b.x) * 0.5;
          const midY = (a.y + b.y) * 0.5;
          a.hitDone = true;
          b.hitDone = true;
          a.life = Math.min(a.life, 0.1);
          b.life = Math.min(b.life, 0.1);
          this.hitstop = 0.1;
          this.shake = 18;
          this.audio.clash?.();
          this.spawnSparks(midX, midY, '#fde047', 26);
          this.spawnPopup(midX, midY - 40, 'CLASH!', '#fde047');
        }
      }
    }
  }

  updateProjectiles(dt) {
    this.checkProjectileClashes();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;

      const def = p.defender;
      let hit = false;
      if (p.type === 'beam') {
        const inFront = p.facing > 0 ? def.x >= p.x - 16 : def.x <= p.x + 16;
        hit = inFront && Math.abs(def.y - 58 - p.y) < p.radius + 38;
      } else {
        hit = Math.hypot(def.x - p.x, def.y - 58 - p.y) < p.radius + 26;
      }

      if (hit && !p.hitDone && def.invuln <= 0) {
        p.hitDone = true;
        const blocked = def.blocking && def.facing !== p.facing;
        const dmg = Math.round(blocked ? p.damage * 0.28 : p.damage);
        def.hp = Math.max(0, def.hp - dmg);
        def.guard = Math.max(0, def.guard - (blocked ? 32 * p.owner.trait.guardBreakMult : 0));
        def.hitstun = blocked ? (def.guard <= 0 ? 0.48 : 0.14) : 0.38;
        def.vx = p.facing * (blocked ? p.knockback * 0.45 : p.knockback);
        this.hitstop = 0.1;
        this.shake = 16;

        if (blocked && def.guard <= 0) {
          this.audio.guardBreak?.();
          this.spawnPopup(def.x, def.y - 110, 'BREAK!', '#f87171');
        } else if (blocked) {
          this.audio.block?.();
        } else {
          this.audio.hit?.(true);
          this.spawnPopup(def.x, def.y - 110, `-${dmg}`, p.color);
          if (p.owner.id === 'p1') {
            this.comboCount += 1;
            this.comboTimer = 1.65;
          }
        }
        this.spawnSparks(def.x, def.y - 58, p.core, 22);
      }

      if (p.life <= 0 || p.x < -120 || p.x > this.width + 120) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  triggerKO(winnerId) {
    this.audio.ko?.();
    this.pendingWinner = winnerId;
    this.phase = 'ko';
    this.phaseTimer = 1.15;
    this.shake = 20;
    this.showCallout('K.O.!', 1.1);
  }

  finalizeRound() {
    if (this.pendingWinner === 'p1') this.p1Wins++;
    else if (this.pendingWinner === 'p2') this.p2Wins++;

    if (this.p1Wins >= this.roundsToWin || this.p2Wins >= this.roundsToWin) {
      this.running = false;
      this.phase = 'idle';
      this.onMatchEnd(this.p1Wins > this.p2Wins ? `${this.p1.name} WINS!` : `${this.p2.name} WINS!`);
      return;
    }

    this.round++;
    this.resetRound();
  }

  step(timestamp) {
    if (!this.lastTime) this.lastTime = timestamp;
    const rawDt = Math.min(0.05, (timestamp - this.lastTime) / 1000);
    this.lastTime = timestamp;

    // Ambient embers
    for (const e of this.embers) {
      e.y -= e.v * rawDt;
      if (e.y < -10) {
        e.y = this.height + 10;
        e.x = Math.random() * this.width;
      }
    }

    if (this.calloutTimer > 0) this.calloutTimer = Math.max(0, this.calloutTimer - rawDt);

    if (this.running && !this.paused) {
      const simDt = this.phase === 'ko' ? rawDt * 0.28 : rawDt;

      if (this.phase === 'intro') {
        this.phaseTimer -= rawDt;
        this.p1.update(rawDt, 44, this.width - 44);
        this.p2.update(rawDt, 44, this.width - 44);
        if (this.phaseTimer <= 0) {
          this.phase = 'play';
          this.showCallout('FIGHT!', 0.65);
        }
      } else if (this.phase === 'ko') {
        this.phaseTimer -= rawDt;
        this.p1.update(simDt, 44, this.width - 44);
        this.p2.update(simDt, 44, this.width - 44);
        if (this.phaseTimer <= 0) {
          this.finalizeRound();
        }
      } else if (this.hitstop > 0) {
        this.hitstop -= rawDt;
      } else if (this.phase === 'play') {
        this.roundTimer = Math.max(0, this.roundTimer - rawDt);
        if (this.comboTimer > 0) this.comboTimer -= rawDt;
        else this.comboCount = 0;

        this.applyPlayerInput(rawDt);

        if (!this.p1.attack && !this.p2.attack && !this.p1.specialState && !this.p2.specialState) {
          this.p1.facing = this.p2.x >= this.p1.x ? 1 : -1;
          this.p2.facing = this.p1.x >= this.p2.x ? 1 : -1;
        }

        this.p1.update(rawDt, 44, this.width - 44);
        this.p2.update(rawDt, 44, this.width - 44);
        this.resolveCombat(this.p1, this.p2);
        this.resolveCombat(this.p2, this.p1);
        this.updateProjectiles(rawDt);

        if (this.p1.hp <= 0 || this.p2.hp <= 0 || this.roundTimer <= 0) {
          const winner = this.p1.hp === this.p2.hp ? null : this.p1.hp > this.p2.hp ? 'p1' : 'p2';
          this.triggerKO(winner);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= simDt;
        pt.x += pt.vx * simDt;
        pt.y += pt.vy * simDt;
        pt.vy += 680 * simDt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= rawDt;
        pop.y += pop.vy * rawDt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    this.shake = Math.max(0, this.shake - rawDt * 38);
    this.render();
    this.onHudUpdate({
      p1Name: this.p1.name,
      p2Name: this.p2.name,
      p1Hp: this.p1.hp,
      p2Hp: this.p2.hp,
      p1Guard: this.p1.guard,
      p2Guard: this.p2.guard,
      p1Super: this.p1.superMeter,
      p2Super: this.p2.superMeter,
      p1SpecialReady: this.p1.superMeter >= this.p1.charDef.special.cost,
      p1Wins: this.p1Wins,
      p2Wins: this.p2Wins,
      comboCount: this.comboCount,
      round: this.round,
      timer: Math.ceil(this.roundTimer),
      mode: this.mode,
      paused: this.paused,
    });

    requestAnimationFrame((t) => this.step(t));
  }

  renderBackdrop(ctx) {
    // Sunset / twilight anime sky
    const sky = ctx.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, '#090e24');
    sky.addColorStop(0.52, '#1e2958');
    sky.addColorStop(0.8, '#581c6b');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.width, this.height);

    // Distant moon
    ctx.fillStyle = 'rgba(254, 243, 199, 0.22)';
    ctx.beginPath();
    ctx.arc(this.width * 0.5, 145, 76, 0, Math.PI * 2);
    ctx.fill();

    // Parallax mountain range
    const camShift = ((this.p1.x + this.p2.x) * 0.5 - this.width * 0.5) * 0.08;
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(0, this.groundY);
    ctx.lineTo(140 - camShift, 260);
    ctx.lineTo(310 - camShift, 340);
    ctx.lineTo(500 - camShift, 225);
    ctx.lineTo(710 - camShift, 330);
    ctx.lineTo(860 - camShift, 250);
    ctx.lineTo(this.width, this.groundY);
    ctx.closePath();
    ctx.fill();

    // Dojo torii pillars
    const pillarXs = [190, 770];
    ctx.fillStyle = '#7f1d1d';
    for (const px of pillarXs) {
      ctx.fillRect(px - camShift * 1.4, this.groundY - 220, 22, 220);
    }
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(150 - camShift * 1.4, this.groundY - 236, 682, 20);

    // Floating embers
    for (const e of this.embers) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dojo floor
    ctx.fillStyle = '#1d2638';
    ctx.fillRect(0, this.groundY, this.width, this.height - this.groundY);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, this.groundY);
    ctx.lineTo(this.width, this.groundY);
    ctx.stroke();
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    this.renderBackdrop(ctx);

    this.p1.draw(ctx);
    this.p2.draw(ctx);

    for (const p of this.projectiles) {
      ctx.save();
      if (p.type === 'beam') {
        const endX = p.facing > 0 ? this.width : 0;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(Math.min(p.x, endX), p.y - p.radius, Math.abs(endX - p.x), p.radius * 2);
        ctx.fillStyle = p.core;
        ctx.globalAlpha = 0.95;
        ctx.fillRect(Math.min(p.x, endX), p.y - p.radius * 0.45, Math.abs(endX - p.x), p.radius * 0.9);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.core;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const pt of this.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
    }

    // Floating damage / status popups
    ctx.textAlign = 'center';
    ctx.font = '900 20px system-ui, sans-serif';
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // Center round / KO callout
    if (this.calloutTimer > 0 && this.calloutText) {
      ctx.save();
      ctx.font = '900 58px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 8;
      ctx.strokeText(this.calloutText, this.width * 0.5, this.height * 0.4);
      ctx.fillText(this.calloutText, this.width * 0.5, this.height * 0.4);
      ctx.restore();
    }

    ctx.restore();
  }
}
