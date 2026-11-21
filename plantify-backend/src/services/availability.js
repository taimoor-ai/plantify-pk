import mongoose from 'mongoose';
import Inventory from '../models/Inventory.js';
import Plant from '../models/Plant.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(String(id));

// plant id -> { quantity, lowThreshold } (saare sections ka total)
async function stockMap(plantIds) {
  if (!plantIds.length) return new Map();
  const rows = await Inventory.aggregate([
    { $match: { plant: { $in: plantIds.map(toObjectId) } } },
    {
      $group: {
        _id: '$plant',
        quantity: { $sum: '$quantity' },
        lowThreshold: { $max: '$lowStockThreshold' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

function toStatus(row) {
  const quantity = row?.quantity ?? 0;
  const low = row?.lowThreshold ?? 5;
  if (quantity <= 0) return { stockStatus: 'out_of_stock', quantity: 0 };
  if (quantity <= low) return { stockStatus: 'low_stock', quantity };
  return { stockStatus: 'in_stock', quantity };
}

// Plain objects ke array mein stockStatus jorta hai. Exact quantity sirf staff ko.
export async function attachStock(plants, { includeQuantity = false } = {}) {
  const map = await stockMap(plants.map((p) => p._id));
  return plants.map((p) => {
    const { stockStatus, quantity } = toStatus(map.get(String(p._id)));
    return { ...p, stockStatus, ...(includeQuantity ? { stockQuantity: quantity } : {}) };
  });
}

// Detect hua plant stock mein na ho to milte-julte available plants
export async function findAlternatives(plant, limit = 6) {
  const inStockRows = await Inventory.aggregate([
    { $group: { _id: '$plant', quantity: { $sum: '$quantity' } } },
    { $match: { quantity: { $gt: 0 } } },
  ]);
  const inStockIds = inStockRows.map((r) => r._id).filter((id) => String(id) !== String(plant._id));
  if (!inStockIds.length) return [];

  const base = { _id: { $in: inStockIds }, isActive: true, isSellable: true };
  const select = 'name urduName category price images care.placement';

  const sameCategory = await Plant.find({ ...base, category: plant.category }).select(select).limit(limit).lean();
  let result = sameCategory;

  if (result.length < limit && plant.care?.placement) {
    const taken = result.map((p) => p._id);
    const samePlacement = await Plant.find({
      ...base,
      _id: { $in: inStockIds.filter((id) => !taken.some((t) => String(t) === String(id))) },
      'care.placement': { $in: [plant.care.placement, 'both'] },
    })
      .select(select)
      .limit(limit - result.length)
      .lean();
    result = [...result, ...samePlacement];
  }

  return result.map((p) => ({ ...p, stockStatus: 'in_stock' }));
}
