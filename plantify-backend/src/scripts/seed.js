import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import User, { ROLES } from '../models/User.js';
import Plant from '../models/Plant.js';
import Section from '../models/Section.js';
import Inventory from '../models/Inventory.js';

const sections = [
  { name: 'Rose Section', description: 'Roses aur flowering shrubs', watering: { moistureThreshold: 45, durationMinutes: 12 } },
  { name: 'Sunflower Section', description: 'Seasonal flowers', watering: { moistureThreshold: 35, durationMinutes: 8 } },
  { name: 'Indoor Greenhouse', description: 'Money plant, snake plant, palms', watering: { moistureThreshold: 40, durationMinutes: 6 } },
];

const plants = [
  { name: 'Money Plant', urduName: 'منی پلانٹ', scientificName: 'Epipremnum aureum', category: 'indoor', price: 350, tags: ['indoor', 'low-light'], careInfo: { water: 'Hafte mein 1-2 baar', sunlight: 'Indirect light', soil: 'Well-drained' }, section: 'Indoor Greenhouse', quantity: 120 },
  { name: 'Snake Plant', urduName: 'سانپ پودا', scientificName: 'Dracaena trifasciata', category: 'indoor', price: 600, tags: ['indoor', 'low-maintenance'], careInfo: { water: '10-14 din baad', sunlight: 'Low to bright', soil: 'Sandy' }, section: 'Indoor Greenhouse', quantity: 60 },
  { name: 'Rose (Desi)', urduName: 'گلاب', scientificName: 'Rosa indica', category: 'flowering', price: 250, tags: ['outdoor', 'flowering'], careInfo: { water: 'Rozana subah', sunlight: 'Full sun 6+ ghante', soil: 'Loamy' }, section: 'Rose Section', quantity: 200 },
  { name: 'Sunflower', urduName: 'سورج مکھی', scientificName: 'Helianthus annuus', category: 'seasonal', price: 120, tags: ['outdoor', 'seasonal'], careInfo: { water: 'Din mein ek baar', sunlight: 'Full sun', soil: 'Well-drained' }, section: 'Sunflower Section', quantity: 150 },
];

async function seed() {
  await connectDB();

  // Admin
  let admin = await User.findOne({ email: env.SEED_ADMIN_EMAIL });
  if (!admin) {
    admin = await User.create({
      name: env.SEED_ADMIN_NAME,
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
      role: ROLES.ADMIN,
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

  // Plants + inventory (dobara run karne par duplicate nahi banta)
  for (const { section, quantity, ...plantData } of plants) {
    const plant = await Plant.findOneAndUpdate({ name: plantData.name }, plantData, { upsert: true, new: true });
    await Inventory.findOneAndUpdate(
      { plant: plant._id, section: sectionByName[section]._id },
      { $setOnInsert: { quantity } },
      { upsert: true }
    );
  }

  console.log(`Seeded ${sections.length} sections, ${plants.length} plants with inventory.`);
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await disconnectDB();
  process.exit(1);
});
