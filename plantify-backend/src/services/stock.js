import Inventory from '../models/Inventory.js';

/**
 * Stock minus karna (confirm par).
 *
 * - Har row par atomic conditional update: `quantity >= take`, isliye do bills ek saath
 *   bechein to bhi stock kabhi negative nahi hota.
 * - Poori quantity na mile to KUCH bhi nahi ghatata (partial deduction nahi); bill phir bhi bikti hai.
 * - Section di ho to sirf us section se, warna jahan stock ho (sabse zyada wale se shuru).
 * - Return: { ok: true, deductions: [{ section, quantity }] }
 *           { ok: false, reason: 'no_stock' | 'insufficient_stock' | 'stock_busy', available }
 */
export async function deductStock({ plant, section, quantity }) {
  let available = 0;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const rows = await Inventory.find({ plant, ...(section ? { section } : {}), quantity: { $gt: 0 } })
      .sort({ quantity: -1 })
      .select('quantity section')
      .lean();

    available = rows.reduce((sum, r) => sum + r.quantity, 0);
    if (available < quantity) {
      return { ok: false, reason: available <= 0 ? 'no_stock' : 'insufficient_stock', available };
    }

    const taken = [];
    let remaining = quantity;
    let conflict = false;

    for (const row of rows) {
      if (remaining <= 0) break;
      const take = Math.min(row.quantity, remaining);
      // Agar is dauran kisi aur ne stock le liya to quantity < take hogi aur ye null dega
      const updated = await Inventory.findOneAndUpdate({ _id: row._id, quantity: { $gte: take } }, { $inc: { quantity: -take } });
      if (!updated) {
        conflict = true;
        break;
      }
      taken.push({ section: row.section, quantity: take });
      remaining -= take;
    }

    if (!conflict && remaining <= 0) return { ok: true, deductions: taken };

    await restoreStock(plant, taken); // jo le liya tha wapas rakh do, phir dobara koshish
  }

  return { ok: false, reason: 'stock_busy', available };
}

// Stock wapas (cancel par). Inventory row beech mein delete ho gayi ho to dobara ban jati hai.
// Beech mein error aaye to jo sections wapas ho chuke the unhe undo karke error aage bhejta hai,
// taake aadha-restore na rahe.
export async function restoreStock(plant, deductions = []) {
  const done = [];
  try {
    for (const d of deductions) {
      await Inventory.updateOne(
        { plant, section: d.section },
        { $inc: { quantity: d.quantity }, $setOnInsert: { lowStockThreshold: 5 } },
        { upsert: true }
      );
      done.push(d);
    }
  } catch (err) {
    await reapplyDeductions(plant, done).catch(() => {});
    throw err;
  }
}

// restoreStock ko undo karna (cancel beech mein fail ho jaye to). Best effort.
export async function reapplyDeductions(plant, deductions = []) {
  for (const d of deductions) {
    await Inventory.updateOne({ plant, section: d.section, quantity: { $gte: d.quantity } }, { $inc: { quantity: -d.quantity } });
  }
}
