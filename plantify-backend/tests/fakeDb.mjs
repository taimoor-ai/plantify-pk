// Minimal in-memory stand-in for MongoDB, patched onto Mongoose models (static methods + save).
// Supports the query/update operators the Plantify code uses. Not a general Mongo; just enough to run the real
// controllers/services end to end without a database server.
const isOid = (v) => v && typeof v === 'object' && v._bsontype === 'ObjectId';
export const norm = (v) => (isOid(v) ? String(v) : v instanceof Date ? v.getTime() : v);

export function clone(v) {
  if (v === null || v === undefined) return v;
  if (isOid(v)) return String(v);
  if (v instanceof Date) return new Date(v.getTime());
  if (Array.isArray(v)) return v.map(clone);
  if (typeof v === 'object') {
    if (typeof v.toObject === 'function') return clone(v.toObject({ virtuals: false, depopulate: true }));
    const o = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) o[k] = clone(x);
    return o;
  }
  return v;
}

// get all values at a dotted path (flattening arrays)
function getAll(obj, path) {
  let cur = [obj];
  for (const part of path.split('.')) {
    const next = [];
    for (const c of cur) {
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach((x) => x != null && next.push(x[part]));
      else next.push(c[part]);
    }
    cur = next;
  }
  return cur.flatMap((x) => (Array.isArray(x) ? [x, ...x] : [x]));
}
const getOne = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

const typeOk = (v, t) => (t === 'string' ? typeof v === 'string' : t === 'objectId' ? v != null && typeof v === 'string' : t === 'number' ? typeof v === 'number' : false);

function evalExpr(e, doc) {
  if (typeof e === 'string' && e.startsWith('$')) return getOne(doc, e.slice(1));
  if (e && typeof e === 'object' && !Array.isArray(e)) {
    const [op, args] = Object.entries(e)[0];
    const a = args.map((x) => evalExpr(x, doc));
    if (op === '$add') return a.reduce((n, x) => n + x, 0);
    if (op === '$lte') return a[0] <= a[1];
    if (op === '$gte') return a[0] >= a[1];
    throw new Error('fake: unsupported $expr op ' + op);
  }
  return e;
}

export function match(doc, filter = {}) {
  return Object.entries(filter).every(([k, cond]) => {
    if (k === '$or') return cond.some((f) => match(doc, f));
    if (k === '$and') return cond.every((f) => match(doc, f));
    if (k === '$expr') return !!evalExpr(cond, doc);
    const vals = getAll(doc, k);
    const isOp = cond && typeof cond === 'object' && !isOid(cond) && !(cond instanceof Date) && !Array.isArray(cond) && Object.keys(cond).some((x) => x.startsWith('$'));
    if (!isOp) {
      if (cond === null || cond === undefined) return vals.every((v) => v == null);
      if (cond instanceof RegExp) return vals.some((v) => typeof v === 'string' && cond.test(v));
      return vals.some((v) => norm(v) === norm(cond));
    }
    return Object.entries(cond).every(([op, arg]) => {
      switch (op) {
        case '$in': return vals.some((v) => arg.some((a) => norm(a) === norm(v)) || (v == null && arg.includes(null)));
        case '$nin': return !vals.some((v) => arg.some((a) => norm(a) === norm(v)));
        case '$ne': return !vals.some((v) => norm(v) === norm(arg));
        case '$gt': return vals.some((v) => v != null && norm(v) > norm(arg));
        case '$gte': return vals.some((v) => v != null && norm(v) >= norm(arg));
        case '$lt': return vals.some((v) => v != null && norm(v) < norm(arg));
        case '$lte': return vals.some((v) => v != null && norm(v) <= norm(arg));
        case '$exists': return arg ? vals.some((v) => v !== undefined) : vals.every((v) => v === undefined);
        case '$type': return vals.some((v) => typeOk(v, arg));
        default: throw new Error('fake: unsupported operator ' + op);
      }
    });
  });
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) cur = cur[parts[i]] ??= {};
  cur[parts.at(-1)] = value;
}
function unsetPath(obj, path) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) { cur = cur[parts[i]]; if (!cur) return; }
  delete cur[parts.at(-1)];
}

let counter = 1;
const newId = () => (counter++).toString(16).padStart(24, '0');

export function installFake(models) {
  const store = {}; // name -> Map
  const failures = {}; // 'Model.method' -> Error to throw once
  const col = (M) => (store[M.modelName] ??= new Map());

  const applyUpdate = (doc, u, inserting) => {
    for (const [k, v] of Object.entries(u.$set || {})) setPath(doc, k, clone(v));
    if (inserting) for (const [k, v] of Object.entries(u.$setOnInsert || {})) setPath(doc, k, clone(v));
    for (const k of Object.keys(u.$unset || {})) unsetPath(doc, k);
    for (const [k, v] of Object.entries(u.$inc || {})) setPath(doc, k, (getOne(doc, k) || 0) + v);
    for (const [k, v] of Object.entries(u.$push || {})) {
      const arr = getOne(doc, k) || [];
      arr.push({ ...clone(v), _id: newId() });
      setPath(doc, k, arr);
    }
    for (const [k, v] of Object.entries(u.$addToSet || {})) {
      const arr = getOne(doc, k) || [];
      if (!arr.some((x) => norm(x) === norm(v))) arr.push(clone(v));
      setPath(doc, k, arr);
    }
    for (const [k, v] of Object.entries(u.$pull || {})) setPath(doc, k, (getOne(doc, k) || []).filter((x) => !(v && typeof v === 'object' && !isOid(v) ? match(x, v) : norm(x) === norm(v))));
  };

  const checkUnique = (M, plain, selfId) => {
    for (const [fields, opts] of M.schema.indexes()) {
      if (!opts?.unique) continue;
      if (opts.partialFilterExpression && !match(plain, opts.partialFilterExpression)) continue;
      const keys = Object.keys(fields);
      const vals = keys.map((k) => getOne(plain, k));
      if (vals.every((v) => v == null)) continue; // sparse-like
      for (const other of col(M).values()) {
        if (String(other._id) === String(selfId)) continue;
        if (opts.partialFilterExpression && !match(other, opts.partialFilterExpression)) continue;
        if (keys.every((k, i) => norm(getOne(other, k) ?? null) === norm(vals[i] ?? null))) {
          const err = new Error(`E11000 duplicate key ${keys.join(',')}`);
          err.code = 11000;
          err.keyPattern = Object.fromEntries(keys.map((k) => [k, 1]));
          err.keyValue = Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
          throw err;
        }
      }
    }
  };

  const insert = (M, doc) => {
    const plain = clone(doc);
    plain._id ??= newId();
    checkUnique(M, plain, plain._id);
    col(M).set(String(plain._id), plain);
    return plain;
  };
  const hyd = (M, plain) => (plain ? M.hydrate(clone(plain)) : null);

  const fail = (M, name) => {
    const k = `${M.modelName}.${name}`;
    if (failures[k]) { const e = failures[k]; delete failures[k]; throw e; }
  };

  // thenable query supporting the chain methods used in the code base
  const query = (M, run) => {
    const st = { sort: null, skip: 0, limit: Infinity, lean: false, select: null };
    const q = {
      sort: (s) => ((st.sort = s), q), skip: (n) => ((st.skip = n), q), limit: (n) => ((st.limit = n), q),
      select: (sp) => ((st.select = typeof sp === 'string' && !sp.includes('+') ? sp : null), q), populate: () => q, lean: () => ((st.lean = true), q),
      exec: () => Promise.resolve().then(() => run(st)),
      then: (res, rej) => Promise.resolve().then(() => run(st)).then(res, rej),
    };
    return q;
  };
  const sorted = (rows, s) => {
    if (!s) return rows;
    return [...rows].sort((a, b) => {
      for (const [k, dir] of Object.entries(s)) {
        const x = norm(getOne(a, k)), y = norm(getOne(b, k));
        if (x === y) continue;
        return (x > y ? 1 : -1) * (dir < 0 ? -1 : 1);
      }
      return 0;
    });
  };
  const project = (plain, spec) => {
    if (!spec || !plain) return plain;
    const f = spec.split(/\s+/).filter(Boolean);
    if (f.every((x) => x.startsWith('-'))) { const o = clone(plain); f.forEach((k) => delete o[k.slice(1)]); return o; }
    const o = { _id: plain._id };
    f.filter((k) => !k.startsWith('-')).forEach((k) => { if (k in plain) o[k] = clone(plain[k]); });
    return o;
  };
  const rowsFor = (M, filter, st) => sorted([...col(M).values()].filter((d) => match(d, filter)), st.sort).slice(st.skip, st.skip + st.limit);

  for (const M of Object.values(models)) {
    M.prototype.populate = async function populate() { return this; };
    M.populate = async (d) => d;
    M.create = async (data) => {
      fail(M, 'create');
      const arr = Array.isArray(data) ? data : [data];
      const out = [];
      for (const d of arr) { const doc = new M(d); await doc.save(); out.push(doc); }
      return Array.isArray(data) ? out : out[0];
    };
    M.prototype.save = async function save() {
      fail(M, 'save');
      await this.validate();
      await new Promise((res, rej) => M.schema.s.hooks.execPre('save', this, [], (e) => (e ? rej(e) : res())));
      const plain = clone(this);
      checkUnique(M, plain, plain._id);
      col(M).set(String(plain._id), plain);
      this.isNew = false;
      return this;
    };
    M.find = (f = {}) => query(M, (st) => { const r = rowsFor(M, f, st).map((p) => project(p, st.select)); return st.lean ? r.map(clone) : r.map((p) => hyd(M, p)); });
    M.findOne = (f = {}) => query(M, (st) => { const r = project(rowsFor(M, f, { ...st, limit: 1 })[0], st.select); return st.lean ? clone(r) ?? null : hyd(M, r); });
    M.findById = (id) => M.findOne({ _id: id });
    M.countDocuments = async (f = {}) => [...col(M).values()].filter((d) => match(d, f)).length;
    M.exists = async (f = {}) => { const r = [...col(M).values()].find((d) => match(d, f)); return r ? { _id: r._id } : null; };
    M.findOneAndUpdate = (f, u, o = {}) => query(M, async () => {
      fail(M, 'findOneAndUpdate');
      let plain = [...col(M).values()].find((d) => match(d, f));
      const before = plain ? clone(plain) : null;
      if (!plain) {
        if (!o.upsert) return null;
        const base = {};
        for (const [k, v] of Object.entries(f)) if (!k.startsWith('$') && !(v && typeof v === 'object' && !isOid(v))) setPath(base, k, v);
        applyUpdate(base, u, true);
        const doc = new M(base);
        plain = insert(M, doc);
      } else {
        const next = clone(plain);
        applyUpdate(next, u, false);
        checkUnique(M, next, next._id);
        col(M).set(String(next._id), next);
        plain = next;
      }
      return hyd(M, o.new ? plain : before);
    });
    M.findByIdAndUpdate = (id, u, o) => M.findOneAndUpdate({ _id: id }, u && Object.keys(u).some((k) => k.startsWith('$')) ? u : { $set: u }, o);
    M.findOneAndDelete = (f) => query(M, async () => { const p = [...col(M).values()].find((d) => match(d, f)); if (p) col(M).delete(String(p._id)); return hyd(M, p); });
    M.findByIdAndDelete = (id) => M.findOneAndDelete({ _id: id });
    M.updateOne = async (f, u, o = {}) => {
      fail(M, 'updateOne');
      const p = [...col(M).values()].find((d) => match(d, f));
      if (p) { const next = clone(p); applyUpdate(next, u, false); col(M).set(String(next._id), next); return { matchedCount: 1, modifiedCount: 1 }; }
      if (o.upsert) { const base = {}; for (const [k, v] of Object.entries(f)) if (!k.startsWith('$') && !(v && typeof v === 'object' && !isOid(v))) setPath(base, k, v); applyUpdate(base, u, true); insert(M, new M(base)); return { upsertedCount: 1 }; }
      return { matchedCount: 0, modifiedCount: 0 };
    };
    M.updateMany = async (f, u) => {
      fail(M, 'updateMany');
      let n = 0;
      for (const p of [...col(M).values()]) if (match(p, f)) { const next = clone(p); applyUpdate(next, u, false); col(M).set(String(next._id), next); n += 1; }
      return { matchedCount: n, modifiedCount: n };
    };
    M.deleteMany = async () => { col(M).clear(); return {}; };
    // $match + $group only
    M.aggregate = async (pipeline) => {
      let rows = [...col(M).values()].map(clone);
      for (const stage of pipeline) {
        if (stage.$match) rows = rows.filter((d) => match(d, stage.$match));
        else if (stage.$group) {
          const groups = new Map();
          for (const d of rows) {
            const idSpec = stage.$group._id;
            const id = typeof idSpec === 'string' ? getOne(d, idSpec.slice(1)) : Object.fromEntries(Object.entries(idSpec).map(([k, v]) => [k, getOne(d, v.slice(1))]));
            const key = JSON.stringify(id);
            const g = groups.get(key) || { _id: id };
            for (const [k, spec] of Object.entries(stage.$group)) {
              if (k === '_id') continue;
              const add = spec.$sum === 1 ? 1 : getOne(d, spec.$sum.slice(1)) || 0;
              g[k] = (g[k] || 0) + add;
            }
            groups.set(key, g);
          }
          rows = [...groups.values()];
        } else throw new Error('fake: unsupported stage');
      }
      return rows;
    };
  }
  return { store, failures, col, raw: (M) => [...col(M).values()] };
}
