import Plant from '../models/Plant.js';
import Section from '../models/Section.js';
import Customer from '../models/Customer.js';
import Inventory from '../models/Inventory.js';
import ApiError from '../utils/ApiError.js';

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Hisaab hamesha server par: subtotal, discount (amount ya percent), delivery, total
export function computeTotals(items, discount, deliveryCharge = 0) {
  const subtotal = round2(items.reduce((sum, i) => sum + i.lineTotal, 0));

  let discountAmount = 0;
  if (discount && discount.value > 0) {
    discountAmount = discount.type === 'percent' ? round2((subtotal * discount.value) / 100) : discount.value;
    discountAmount = round2(Math.min(discountAmount, subtotal)); // discount subtotal se zyada nahi ho sakta
  }

  // Tax discount ke baad wali raqam par
  const lineTax = items.reduce((sum, i) => sum + (i.lineTotal * (i.taxRate || 0)) / 100, 0);
  const taxAmount = subtotal > 0 ? round2((lineTax * (subtotal - discountAmount)) / subtotal) : 0;

  const total = round2(subtotal - discountAmount + taxAmount + deliveryCharge);
  return { subtotal, discountAmount, taxAmount, total };
}

// Client ki items list ko bill lines mein badalta hai.
//
// Bill kabhi stock ki wajah se block nahi hoti: nursery wohi bechti hai jo physically maujood ho.
//   { plant }                      catalog ki plant (naam + price snapshot; stock confirm par ghatega)
//   { kind: 'other_plant', name }  catalog mein nahi hai, phir bhi bill aur records mein track hogi
//   { name }                       custom (pot, khaad, service)
export async function buildItems(input) {
  const plantIds = [...new Set(input.filter((i) => i.plant).map((i) => String(i.plant)))];
  const sectionIds = [...new Set(input.filter((i) => i.plant && i.section).map((i) => String(i.section)))];

  const [plants, sectionCount] = await Promise.all([
    plantIds.length ? Plant.find({ _id: { $in: plantIds } }).select('name price').lean() : [],
    sectionIds.length ? Section.countDocuments({ _id: { $in: sectionIds } }) : 0,
  ]);

  if (sectionCount !== sectionIds.length) throw ApiError.badRequest('One or more sections do not exist');
  const plantById = new Map(plants.map((p) => [String(p._id), p]));

  return input.map((item, idx) => {
    const line = `Item ${idx + 1}`;

    if (item.plant) {
      const plant = plantById.get(String(item.plant));
      if (!plant) throw ApiError.badRequest(`${line}: plant does not exist`);

      // Catalog mein price na ho (e.g. sirf-information wali plant) to staff rate khud de
      const unitPrice = item.unitPrice ?? plant.price;
      if (unitPrice == null) {
        throw ApiError.badRequest(`${line}: "${plant.name}" has no catalog price, please give a unitPrice`);
      }
      return {
        kind: 'plant',
        plant: plant._id,
        section: item.section,
        name: plant.name,
        listPrice: plant.price,
        unitPrice,
        quantity: item.quantity,
        lineTotal: round2(unitPrice * item.quantity),
        affectsStock: item.affectsStock ?? true,
        taxRate: item.taxRate ?? 0,
      };
    }

    return {
      kind: item.kind === 'other_plant' ? 'other_plant' : 'custom',
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: round2(item.unitPrice * item.quantity),
      affectsStock: false,
      taxRate: item.taxRate ?? 0,
    };
  });
}

// Staff ko pehle hi bata do ke kaunsi line stock ke baghair jayegi (bill phir bhi ban jati hai).
// Section di ho to sirf us section ka stock, warna saare sections ka total dekhte hain.
export async function stockWarnings(lines) {
  const tracked = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => l.kind === 'plant' && l.plant && l.affectsStock !== false);
  if (!tracked.length) return [];

  const plantIds = [...new Set(tracked.map(({ l }) => String(l.plant)))];
  const rows = await Inventory.find({ plant: { $in: plantIds } })
    .select('plant section quantity')
    .lean();

  const warnings = [];
  for (const { l, i } of tracked) {
    const available = rows
      .filter((r) => String(r.plant) === String(l.plant) && (!l.section || String(r.section) === String(l.section)))
      .reduce((sum, r) => sum + r.quantity, 0);

    if (available <= 0) {
      warnings.push({
        item: i + 1,
        name: l.name,
        code: 'no_stock',
        message: `"${l.name}" is not in stock: it will be billed without stock deduction`,
      });
    } else if (available < l.quantity) {
      warnings.push({
        item: i + 1,
        name: l.name,
        code: 'insufficient_stock',
        available,
        requested: l.quantity,
        message: `Only ${available} of "${l.name}" in stock (${l.quantity} requested): it will be billed without stock deduction`,
      });
    }
  }
  return warnings;
}

export async function assertCustomerUsable(customerId) {
  const customer = await Customer.findById(customerId).select('isActive');
  if (!customer || !customer.isActive) throw ApiError.badRequest('Customer does not exist or is inactive');
}
