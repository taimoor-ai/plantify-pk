import Plant from '../models/Plant.js';

// Only plant information is ever public: never customer, price, payments or staff data.
export const PLANT_PUBLIC_FIELDS =
  'name urduName scientificName family localNames category description images tags care careRoutine commonConditions';
export const CONDITION_PUBLIC =
  'key name urduName type severity description symptoms causes treatment prevention recoveryNote needsExpert';

// One query for all plants of a bill/passport list: Map<plantId, plant>
export async function loadPublicPlants(passports) {
  const ids = [...new Set(passports.filter((p) => p.plant).map((p) => String(p.plant)))];
  if (!ids.length) return new Map();
  const plants = await Plant.find({ _id: { $in: ids } })
    .select(PLANT_PUBLIC_FIELDS)
    .populate('commonConditions.condition', CONDITION_PUBLIC)
    .lean();
  return new Map(plants.map((pl) => [String(pl._id), pl]));
}

// Public representation of one passport. `passport` must be lean with history.condition populated.
export function toPublicPassport(passport, plantMap) {
  if (passport.status === 'void') {
    return { code: passport.code, status: 'void', message: 'This Plant Passport is no longer valid.' };
  }

  const history = (passport.history || [])
    .filter((h) => h.isPublic !== false)
    .sort((a, b) => new Date(a.at) - new Date(b.at))
    .map((h) => ({
      type: h.type,
      at: h.at,
      title: h.title,
      details: h.details,
      condition: h.condition ?? null,
      confidence: h.confidence ?? null,
      photoUrl: h.photoUrl,
    })); // `by` is deliberately omitted

  const lastDiagnosis = [...history].reverse().find((h) => h.type === 'diagnosis');

  return {
    code: passport.code,
    status: passport.status,
    plantName: passport.plantName,
    quantity: passport.quantity,
    billNumber: passport.billNumber, // reference only; reveals nothing about the customer
    soldAt: passport.soldAt,
    plant: passport.plant ? plantMap.get(String(passport.plant)) ?? null : null,
    health: lastDiagnosis
      ? { isHealthy: !lastDiagnosis.condition, condition: lastDiagnosis.condition, checkedAt: lastDiagnosis.at }
      : null,
    history,
  };
}
