// ML model ke class names ko ek standard shakal dena: "Money Plant-Pest" -> "money_plant_pest"
export function normalizeLabel(value) {
  if (typeof value !== 'string') return value;
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

// Model ne jo labels nahi pehchane unhe "plant nahi hai" samjha jata hai
export const NON_PLANT_LABELS = ['not_plant', 'non_plant', 'background', 'other'];
