import Plant from '../models/Plant.js';
import Section from '../models/Section.js';
import Customer from '../models/Customer.js';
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

  const total = round2(subtotal - discountAmount + deliveryCharge);
  return { subtotal, discountAmount, total };
}

// Client ki items list ko bill lines mein badalta hai (plant ka naam/price snapshot ke saath)
export async function buildItems(input) {
  const plantIds = [...new Set(input.filter((i) => i.plant).map((i) => String(i.plant)))];
  const sectionIds = [...new Set(input.filter((i) => i.section).map((i) => String(i.section)))];

  const [plants, sectionCount] = await Promise.all([
    plantIds.length ? Plant.find({ _id: { $in: plantIds } }).select('name price isActive isSellable').lean() : [],
    sectionIds.length ? Section.countDocuments({ _id: { $in: sectionIds } }) : 0,
  ]);

  if (sectionCount !== sectionIds.length) throw ApiError.badRequest('One or more sections do not exist');
  const plantById = new Map(plants.map((p) => [String(p._id), p]));

  return input.map((item, idx) => {
    const line = `Item ${idx + 1}`;

    if (item.plant) {
      const plant = plantById.get(String(item.plant));
      if (!plant) throw ApiError.badRequest(`${line}: plant does not exist`);
      if (!plant.isActive || !plant.isSellable || plant.price == null) {
        throw ApiError.badRequest(`${line}: "${plant.name}" is not available for sale`);
      }
      const unitPrice = item.unitPrice ?? plant.price;
      return {
        kind: 'plant',
        plant: plant._id,
        section: item.section,
        name: plant.name,
        listPrice: plant.price,
        unitPrice,
        quantity: item.quantity,
        lineTotal: round2(unitPrice * item.quantity),
      };
    }

    // Custom line (pot, khaad, service...): na stock, na passport
    return {
      kind: 'custom',
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineTotal: round2(item.unitPrice * item.quantity),
    };
  });
}

export async function assertCustomerUsable(customerId) {
  const customer = await Customer.findById(customerId).select('isActive');
  if (!customer || !customer.isActive) throw ApiError.badRequest('Customer does not exist or is inactive');
}
