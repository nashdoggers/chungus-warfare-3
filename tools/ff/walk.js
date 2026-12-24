'use strict';
// Walks a whole 64-bit zone the way the game loads it: every asset, every pointer, every block offset.
// Two independent checks prove a walk: it must end exactly at the end of the zone, and the block sizes it
// adds up must equal the ones in the zone header.
const { Schema, evaluate, PTR } = require('./schema');
const ff = require('./fflib');

const B = { TEMP: 0, RUNTIME: 2, VIRTUAL: 3 };
const PLACE = 4; // alignment of pointer arrays in a block
const INSERT_ALIGN = 8;
const NONE = 0, FOLLOW = 1, INSERT = 2, SHARED = 3;
const ASSET_ENUM = { AssetPhysPreset: 0, AssetPhysCollMap: 1, AssetXAnim: 2, AssetXModelSurfs: 3, AssetXModel: 4, AssetMaterial: 5,
  AssetPixelShader: 6, AssetVertexShader: 7, AssetVertexDecl: 8, AssetTechniqueSet: 9, AssetImage: 10, AssetSound: 11, AssetSoundCurve: 12,
  AssetLoadedSound: 13, AssetClipMap: 14, AssetComWorld: 15, AssetGlassWorld: 16, AssetPathData: 17, AssetVehicleTrack: 18, AssetMapEnts: 19,
  AssetFxWorld: 20, AssetGfxWorld: 21, AssetLightDef: 22, AssetFont: 24, AssetMenuList: 25, AssetMenu: 26, AssetLocalize: 27,
  AssetAttachment: 28, AssetWeapon: 29, AssetFx: 31, AssetImpactFx: 32, AssetSurfaceFx: 33, AssetRawFile: 38, AssetScript: 39,
  AssetStringTable: 40, AssetLeaderboard: 41, AssetStructuredDataDef: 42, AssetTracer: 43, AssetVehicle: 44, AssetAddonMapEnts: 45 };

const up = (n, a) => Math.ceil(n / a) * a;

class Walker {
  constructor(schema, zone, { loose = false } = {}) {
    this.s = schema; this.z = zone; this.info = ff.parseZone(zone); this.loose = loose;
    this.pos = ff.XFILE_SIZE;
    this.block = new Array(9).fill(0);
    this.cur = B.VIRTUAL;
    this.temp = 0; this.tempMax = 0;
    this.inst = new Map();
    this.loaded = new Map(); // pointer location -> where its data starts (only while an asset loads)
    this.shared = []; // stream offsets of pointers that hold a block offset
    this.segs = []; // [virtual offset, stream offset, size] of everything placed in the virtual block
    this.assets = [];
    this.trace = [];
    this.nameAts = new Map(); // name pointer location -> asset
    this.byType = new Map();
    for (const [n, t] of schema.assets) this.byType.set(ASSET_ENUM[n], t);
    this.heavyCache = new Map(); this.dynCache = new Map();
  }

  // ---- stream and blocks
  align(a) { this.block[this.cur] = up(this.block[this.cur], a); if (this.cur === B.TEMP) this.tempMax = Math.max(this.tempMax, this.block[0]); }
  take(size) {
    const at = this.pos;
    if (this.cur === B.VIRTUAL && size) this.segs.push([this.block[this.cur], at, size]);
    this.block[this.cur] += size;
    if (this.cur === B.TEMP) this.tempMax = Math.max(this.tempMax, this.block[0]);
    if (this.cur === B.RUNTIME) return -1; // zero-filled at run time, nothing in the file
    this.pos += size;
    if (this.pos > this.z.length || size < 0) throw new Error(`ran past the end of the zone (wanted ${size})`);
    return at;
  }
  within(block, fn) { const old = this.cur; this.cur = block; try { return fn(); } finally { this.cur = old; } }

  ptr(at) {
    const lo = this.z.readUInt32LE(at), hi = this.z.readUInt32LE(at + 4);
    if (hi === 0xffffffff && lo === 0xffffffff) return FOLLOW;
    if (hi === 0xffffffff && lo === 0xfffffffe) return INSERT;
    if (hi === 0 && lo === 0) return NONE;
    const v = lo - 1, b = v >>> 28, o = v & 0x0fffffff;
    if (hi !== 0 || b > 8 || (o >= this.info.blocks[b] && !this.loose)) throw new Error(`bad pointer ${hi.toString(16)}:${lo.toString(16)} at 0x${at.toString(16)}`);
    return SHARED;
  }
  /** An "insert" pointer reserves a slot in the virtual block that later pointers can refer to. */
  insert() { this.within(B.VIRTUAL, () => { this.align(INSERT_ALIGN); this.segs.push([this.block[B.VIRTUAL], -1, PTR]); this.block[B.VIRTUAL] += PTR; }); }
  addShared(at) { this.shared.push(at); }

  // ---- expressions
  prim(t, at) {
    while (t.k === 'alias') t = t.of;
    if (t.k === 'ptr') return this.ptr(at) === NONE ? 0 : 1;
    if (t.k !== 'prim') throw new Error('not a number');
    if (t.float) return this.z.readFloatLE(at);
    const z = this.z;
    switch (t.size) {
      case 1: return t.signed ? z.readInt8(at) : z[at];
      case 2: return t.signed ? z.readInt16LE(at) : z.readUInt16LE(at);
      case 4: return t.signed ? z.readInt32LE(at) : z.readUInt32LE(at);
      default: return Number(z.readBigUInt64LE(at));
    }
  }
  eval(p, ctx) {
    return evaluate(p.e, (pathv) => this.lookup(pathv, p.ctx));
  }
  lookup(p, ctx) {
    let t = ctx, k = 0, at;
    if (!this.s.find(ctx, p[0].name)) {
      if (this.s.consts.has(p[0].name)) return this.s.consts.get(p[0].name);
      t = this.s.types.get(p[0].name); k = 1;
      if (!t) throw new Error('unknown name ' + p[0].name);
    }
    at = this.inst.get(t.name);
    if (at === undefined) throw new Error(`no current ${t.name}`);
    if (k === p.length) return at; // pointer arithmetic: address of the current record
    for (; k < p.length; k++) {
      for (const m of this.s.find(t, p[k].name)) { at += m.offset; t = m.type; if (m.bits !== undefined) return (this.z.readUInt32LE(at) >>> m.shift) & ((1 << m.bits) - 1); }
      for (const e of p[k].idx) {
        if (t.k === 'ptr') {
          const data = this.loaded.get(at);
          const diff = this.recordIndex(e);
          return this.prim(t.to, data + diff * this.s.sizeOf(t.to));
        }
        t = t.of; at += evaluate(e, (q) => this.lookup(q, ctx)) * this.s.sizeOf(t);
      }
    }
    if (t.k === 'ptr') return this.loaded.get(at);
    return this.prim(t, at);
  }
  /** GfxCellTree - GfxWorld::aabbTrees: index of the current record in its array. */
  recordIndex(e) {
    if (e.op !== '-') return evaluate(e, (q) => this.lookup(q, null));
    const t = this.s.types.get(e.l.path[0].name);
    return (this.lookup(e.l.path, t) - this.lookup(e.r.path, t)) / this.s.sizeOf(t);
  }

  // ---- type helpers
  dyn(t) { // does the size of this type depend on its contents?
    while (t.k === 'alias') t = t.of;
    if (t.k !== 'struct') return null;
    if (!this.dynCache.has(t)) {
      this.dynCache.set(t, null);
      this.dynCache.set(t, t.members.find((m) => m.props.arraysize || (m.type.k === 'struct' && this.dyn(m.type))) || null);
    }
    return this.dynCache.get(t);
  }
  heavy(t) { // anything to load behind this type?
    if (t.k === 'alias' || t.k === 'arr') return this.heavy(t.of);
    if (t.k === 'ptr') return true;
    if (t.k !== 'struct') return false;
    if (!this.heavyCache.has(t)) {
      this.heavyCache.set(t, true);
      this.heavyCache.set(t, t.members.some((m) => !this.never(m) && this.heavy(m.type)));
    }
    return this.heavyCache.get(t);
  }
  never(m) { return !!(m.props.condition && m.props.condition.never); }
  passes(m, props = m.props) { return !props.condition || (props.condition.e ? !!this.eval(props.condition) : !!props.condition.n); }

  realSize(t, at) {
    const d = this.dyn(t);
    if (!d) return this.s.sizeOf(t);
    while (t.k === 'alias') t = t.of;
    return this.withInst(t, at, () => {
      let m = d;
      if (t.union) {
        m = t.order.filter((q) => !this.never(q)).find((q) => this.passes(q));
        if (!m) return this.s.sizeOf(t);
      } else if (!this.passes(m)) return m.offset;
      if (m.props.arraysize) return m.offset + this.eval(m.props.arraysize) * this.s.sizeOf(m.type.of);
      return m.offset + (m.type.k === 'struct' ? this.realSize(m.type, at + m.offset) : this.s.sizeOf(m.type));
    });
  }
  withInst(t, at, fn) {
    if (!t.name) return fn();
    const had = this.inst.has(t.name), old = this.inst.get(t.name);
    this.inst.set(t.name, at);
    try { return fn(); } finally { if (had) this.inst.set(t.name, old); else this.inst.delete(t.name); }
  }

  // ---- loading
  string(at) {
    const k = this.ptr(at);
    if (k === FOLLOW) {
      this.align(1);
      const e = this.z.indexOf(0, this.pos);
      if (e < 0 || e - this.pos > 200000) throw new Error('unterminated string');
      const rec = this.nameAts.get(at);
      if (rec) rec.inlineAt = this.pos;
      this.take(e - this.pos + 1);
    } else if (k === SHARED) this.addShared(at);
    else if (k === INSERT) throw new Error('string with an insert pointer');
  }

  /** Read the string behind a shared (or null) name pointer. */
  text(at) {
    if (this.ptr(at) === NONE) return null;
    const o = this.toStream((this.z.readUInt32LE(at) - 1) & 0x0fffffff);
    return o < 0 ? '?' : ff.cstr(this.z, o, 4096);
  }
  segment(v) { // index of the piece that covers a virtual block offset
    let l = 0, h = this.segs.length - 1;
    while (l <= h) {
      const m = (l + h) >> 1, g = this.segs[m];
      if (v < g[0]) h = m - 1; else if (v >= g[0] + g[2]) l = m + 1; else return m;
    }
    return -1;
  }
  toStream(v) { // virtual block offset -> stream offset
    const i = this.segment(v);
    return i < 0 || this.segs[i][1] < 0 ? -1 : this.segs[i][1] + v - this.segs[i][0];
  }

  struct(t, at) {
    while (t.k === 'alias') t = t.of;
    if (!this.heavy(t)) return;
    this.withInst(t, at, () => {
      if (t.union) {
        const m = t.order.filter((q) => !this.never(q) && this.heavy(q.type)).find((q) => this.passes(q));
        if (m) this.member(t, m, at + m.offset);
        return;
      }
      for (const m of t.order) if (!this.never(m) && this.heavy(m.type) && this.passes(m)) this.member(t, m, at + m.offset);
    });
  }

  member(t, m, at) {
    this.trace.push(`${t.name || '?'}.${m.name}`);
    if (m.props.arraysize) {
      const n = this.eval(m.props.arraysize), size = this.s.sizeOf(m.type.of);
      for (let i = 0; i < n; i++) this.value(m.type.of, at + i * size, m.props);
    } else this.indexed(m.type, at, m, []);
    this.trace.pop();
  }

  indexed(t, at, m, idx) {
    if (t.k === 'arr') {
      const size = this.s.sizeOf(t.of);
      for (let i = 0; i < t.n; i++) this.indexed(t.of, at + i * size, m, [...idx, i]);
      return;
    }
    let props = m.props;
    for (const s of m.sub) if (s.idx.every((v, k) => v === idx[k])) props = { ...props, [s.key]: s.val };
    this.value(t, at, props);
  }

  value(t, at, props) {
    if (t.k === 'alias') return this.value(t.of, at, props);
    if (t.k === 'struct') return this.struct(t, at);
    if (t.k !== 'ptr') return undefined;
    return this.pointer(t, at, props, false);
  }

  pointer(t, at, props, element) {
    let to = t.to, a = this.s.placeAlign(to);
    while (to.k === 'alias') to = to.of;
    const single = !props.count || element || props.count.e.n === 1;
    if (single && props.string && to.k === 'prim') return this.string(at);
    if (single && to.k === 'struct' && to.asset) return this.asset(to, at);
    const k = this.ptr(at);
    if (k === NONE) return undefined;
    if (k === SHARED) {
      if (!props.reusable) throw new Error('unexpected shared pointer');
      return this.addShared(at);
    }
    return this.within(props.block === undefined ? this.cur : props.block, () => {
      const n = single ? 1 : this.eval(props.count);
      if (!(n >= 0) || n > 1e8) throw new Error(`bad count ${n}`);
      if (props.allocalign) a = evaluate(props.allocalign, () => 0);
      this.align(a);
      if (k === INSERT) this.insert();
      const size = to.k === 'struct' && single && this.dyn(to) ? this.realSize(to, this.pos) : this.s.sizeOf(to) * n;
      const data = this.take(size);
      if (data < 0) return;
      this.loaded.set(at, data);
      if (to.k === 'ptr') for (let i = 0; i < n; i++) this.pointer(to, data + i * PTR, props, true);
      else if (to.k === 'struct' && this.heavy(to)) { const step = this.s.sizeOf(to); for (let i = 0; i < n; i++) this.struct(to, data + i * step); }
    });
  }

  asset(t, at, top) {
    const k = this.ptr(at);
    if (k === NONE) return;
    if (k === SHARED) { this.addShared(at); return; }
    const saved = this.block[B.TEMP], start = this.pos;
    const owner = this.inst; this.inst = new Map();
    this.within(B.TEMP, () => {
      this.align(t.allocalign ? evaluate(t.allocalign, () => 0) : this.s.placeAlign(t));
      if (k === INSERT) this.insert();
      const data = this.take(this.dyn(t) ? this.realSize(t, this.pos) : this.s.sizeOf(t));
      const rec = { type: ASSET_ENUM[t.asset], offset: data, end: 0, top: top === undefined ? null : top, name: null, nameAt: data + this.nameOffset(t), inlineAt: -1 };
      this.nameAts.set(rec.nameAt, rec);
      this.assets.push(rec);
      this.trace.push(t.name);
      this.within(B.VIRTUAL, () => this.struct(t, data));
      this.trace.pop();
      rec.end = this.pos;
    });
    this.inst = owner;
    this.block[B.TEMP] = saved;
    if (start === this.pos) throw new Error('empty asset');
  }

  /** Where a record keeps its name pointer. Most call it "name"; a few use another word or nest it. */
  nameOffset(t) {
    const nested = { Material: ['info', 'name'], menuDef_t: ['window', 'name'] }[t.name];
    const known = nested || [['name', 'aliasName', 'szInternalName', 'fontName', 'filename'].find((n) => this.s.find(t, n))];
    let o = 0, q = t;
    for (const n of known) for (const m of this.s.find(q, n)) { o += m.offset; q = m.type; }
    return o;
  }

  run() {
    const { z, info } = this;
    this.block[B.TEMP] = this.tempMax = ff.LIST_SIZE;
    this.pos += ff.LIST_SIZE;
    if (info.strings.length) {
      this.align(PLACE);
      const list = this.take(PTR * info.strings.length);
      for (let i = 0; i < info.strings.length; i++) this.string(list + PTR * i);
    }
    if (info.assets.length) {
      this.align(PLACE);
      const list = this.take(16 * info.assets.length);
      for (let i = 0; i < info.assets.length; i++) {
        const type = info.assets[i].type, t = this.byType.get(type), from = this.pos;
        if (!t) throw new Error(`asset ${i}: type ${ff.TYPES[type]} has no description`);
        try { this.loaded.clear(); this.asset(t, list + 16 * i + 8, i); } catch (e) {
          e.message = `asset ${i} (${ff.TYPES[type]}) from 0x${from.toString(16)}, at 0x${this.pos.toString(16)}, in ${this.trace.join(' > ')}: ${e.message}`;
          throw e;
        }
      }
    }
    for (const a of this.assets) {
      const v = this.ptr(a.nameAt);
      a.name = v === FOLLOW ? ff.cstr(this.z, a.inlineAt, 4096) : this.text(a.nameAt);
    }
    const blocks = [...this.block]; blocks[0] = this.tempMax;
    this.blocks = blocks;
    this.leftover = z.length - this.pos;
    // The run-time block has no bytes in the file. Big maps want more of it than the known rules give (see the doc).
    this.runtimeShort = info.blocks[B.RUNTIME] - blocks[B.RUNTIME];
    this.blocksMatch = blocks.every((b, i) => i === B.RUNTIME || b === info.blocks[i]);
    this.ok = this.leftover === 0 && this.blocksMatch;
    return this;
  }

}

const walk = (schema, zone, opt) => new Walker(schema, zone, opt).run();

/**
 * Add script and raw files to an existing zone. The asset list grows, so everything behind it in the virtual block
 * moves and each stored pointer has to follow. Placement is worked out by walking the zone before and after.
 */
function addAssets(schema, zone, { scripts = [], raws = [] }) {
  const before = walk(schema, zone);
  if (!before.ok) throw new Error('this zone does not walk cleanly, refusing to edit it');
  const extra = ff.parseZone(ff.buildZone({ scripts, raws })), small = ff.buildZone({ scripts, raws });
  const n = extra.assets.length, grow = 16 * n, { listOffset, dataOffset, assets } = before.info;
  if (!assets.length) return small; // an empty patch zone: nothing to keep
  const out = Buffer.concat([zone.subarray(0, dataOffset), small.subarray(extra.listOffset, extra.dataOffset),
    zone.subarray(dataOffset), small.subarray(extra.dataOffset)]);
  out.writeUInt32LE(out.length - ff.XFILE_SIZE, 0);
  out.writeUInt32LE(assets.length + n, 60);
  const after = walk(schema, out, { loose: true });
  if (after.leftover !== 0) throw new Error('the grown zone does not walk to its end');
  for (const at of before.shared) {
    const v = zone.readUInt32LE(at) - 1;
    if (v >>> 28 !== B.VIRTUAL) continue; // other blocks only grew at their end
    const o = v & 0x0fffffff, i = before.segment(o);
    if (i < 0) throw new Error(`pointer at 0x${at.toString(16)} refers to unused space`);
    out.writeUInt32LE(((B.VIRTUAL << 28) | (after.segs[i][0] + o - before.segs[i][0])) + 1, at < dataOffset ? at : at + grow);
  }
  after.blocks.forEach((b, i) => { if (i !== B.RUNTIME) out.writeUInt32LE(b, 8 + 4 * i); });
  checkAdded(before, walk(schema, out), grow);
  return out;
}

/** Same assets, same names, and every pointer still refers to the very same bytes. */
function checkAdded(before, after, grow) {
  const fail = (m) => { throw new Error('self-check failed: ' + m); };
  if (!after.ok) fail('block sizes');
  if (after.shared.length !== before.shared.length) fail('pointer count');
  before.assets.forEach((a, i) => { if (after.assets[i].name !== a.name || after.assets[i].type !== a.type) fail(`asset ${i}`); });
  for (let k = 0; k < before.shared.length; k++) {
    const v = before.z.readUInt32LE(before.shared[k]) - 1, w = after.z.readUInt32LE(after.shared[k]) - 1;
    if (v >>> 28 !== B.VIRTUAL) { if (v !== w) fail('pointer into another block'); continue; }
    const i = before.segment(v & 0x0fffffff), j = after.segment(w & 0x0fffffff);
    if (i !== j) fail(`pointer ${k} moved to other data`);
    const from = before.toStream(v & 0x0fffffff), to = after.toStream(w & 0x0fffffff);
    if (from >= 0 && to !== (from < before.info.dataOffset ? from : from + grow)) fail(`pointer ${k} target`);
  }
}

module.exports = { Walker, walk, addAssets, Schema };
