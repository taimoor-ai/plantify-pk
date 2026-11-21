// Model ke class names ko database ke mapping se compare karta hai.
//
//   npm run check-labels -- labels.json
//
// labels.json: class names ki list, e.g. ["money_plant_healthy", "money_plant_pest_damage", ...]
// Colab mein (training ke baad):
//   import json; json.dump(class_names, open('labels.json', 'w'))
import fs from 'node:fs';
import { connectDB, disconnectDB } from '../config/db.js';
import Plant from '../models/Plant.js';
import { normalizeLabel } from '../utils/labels.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run check-labels -- <labels.json>');
  process.exit(1);
}

let raw;
try {
  raw = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (err) {
  console.error(`Could not read ${file}: ${err.message}`);
  process.exit(1);
}

// ["a","b"]  ya  {"class_names": [...]}  ya  {"0":"a","1":"b"} teeno chalte hain
const list = Array.isArray(raw) ? raw : raw.class_names || raw.classes || Object.values(raw);
const modelLabels = [...new Set(list.map(normalizeLabel))];

await connectDB();

const plants = await Plant.find({ 'mlClasses.0': { $exists: true } }).populate('mlClasses.condition').lean();
const mapped = new Map(); // label -> { plant, condition }
for (const p of plants) {
  for (const c of p.mlClasses) mapped.set(c.label, { plant: p.name, condition: c.condition?.key ?? 'healthy' });
}

const unmapped = modelLabels.filter((l) => !mapped.has(l));
const stale = [...mapped.keys()].filter((l) => !modelLabels.includes(l));

console.log(`\nModel labels: ${modelLabels.length}, mapped in DB: ${modelLabels.length - unmapped.length}\n`);
for (const l of modelLabels) {
  const m = mapped.get(l);
  console.log(`${m ? 'OK     ' : 'MISSING'}  ${l.padEnd(40)} ${m ? `${m.plant} / ${m.condition}` : ''}`);
}

if (unmapped.length) {
  console.log('\nIn labels ko Plant.mlClasses mein add karo (PATCH /api/plants/:id):');
  for (const l of unmapped) console.log(`  - ${l}`);
}
if (stale.length) {
  console.log('\nDatabase mein ye labels hain magar model mein nahi (spelling ya purana label?):');
  for (const l of stale) console.log(`  - ${l}  (${mapped.get(l).plant})`);
}

await disconnectDB();
process.exit(unmapped.length || stale.length ? 2 : 0);
