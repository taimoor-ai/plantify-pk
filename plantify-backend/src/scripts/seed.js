import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import User, { ROLES } from '../models/User.js';
import Plant from '../models/Plant.js';
import Condition from '../models/Condition.js';
import Section from '../models/Section.js';
import Inventory from '../models/Inventory.js';
import { sections, conditions, plants } from './seedData.js';

// npm run seed            -> safe: upsert, dobara chalane par duplicate nahi banta
// npm run seed -- --reset -> sections/plants/conditions/inventory saaf karke naye sire se (users nahi chhoota)
const reset = process.argv.includes('--reset');

async function seed() {
  await connectDB();

  if (reset) {
    await Promise.all([Inventory.deleteMany({}), Plant.deleteMany({}), Condition.deleteMany({}), Section.deleteMany({})]);
    await Promise.all([Plant.syncIndexes(), Condition.syncIndexes()]); // purane/badle hue indexes theek karo
    console.log('Reset: sections, plants, conditions, inventory cleared.');
  }

  if (env.isProd && env.SEED_ADMIN_PASSWORD === 'Admin@12345') {
    throw new Error('Refusing to seed the default admin password in production. Set SEED_ADMIN_PASSWORD.');
  }

  // Admin
  let admin = await User.findOne({ email: env.SEED_ADMIN_EMAIL });
  if (!admin) {
    admin = await User.create({
      name: env.SEED_ADMIN_NAME,
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
      role: ROLES.ADMIN,
      emailVerified: true,
    });
    console.log(`Admin created: ${admin.email}`);
  } else {
    console.log(`Admin already exists: ${admin.email}`);
  }

  // Sections
  const sectionByName = {};
  for (const s of sections) {
    sectionByName[s.name] = await Section.findOneAndUpdate({ name: s.name }, s, { upsert: true, new: true });
  }

  // Conditions
  const conditionByKey = {};
  for (const c of conditions) {
    let doc = await Condition.findOne({ key: c.key });
    if (!doc) doc = new Condition({ key: c.key });
    doc.set(c);
    await doc.save();
    conditionByKey[c.key] = doc;
  }

  const cid = (key) => {
    if (key === null) return null;
    if (!conditionByKey[key]) throw new Error(`Unknown condition key in seed data: "${key}"`);
    return conditionByKey[key]._id;
  };

  // Plants + inventory
  let stockRows = 0;
  for (const { stock = [], mlClasses = [], commonConditions = [], ...data } of plants) {
    let plant = await Plant.findOne({ name: data.name });
    if (!plant) plant = new Plant({ name: data.name });

    plant.set({
      ...data,
      mlClasses: mlClasses.map((m) => ({ label: m.label, condition: cid(m.condition) })),
      commonConditions: commonConditions.map((c) => ({ condition: cid(c.condition), notes: c.notes })),
    });
    await plant.save();

    for (const row of stock) {
      const section = sectionByName[row.section];
      if (!section) throw new Error(`Unknown section in seed data: "${row.section}"`);
      await Inventory.findOneAndUpdate(
        { plant: plant._id, section: section._id },
        { $setOnInsert: { quantity: row.quantity } },
        { upsert: true }
      );
      stockRows += 1;
    }
  }

  const labelCount = plants.reduce((n, p) => n + (p.mlClasses?.length || 0), 0);
  console.log(
    `Seeded ${sections.length} sections, ${conditions.length} conditions, ${plants.length} plants ` +
      `(${labelCount} ML labels mapped), ${stockRows} inventory rows.`
  );
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await disconnectDB();
  process.exit(1);
});
