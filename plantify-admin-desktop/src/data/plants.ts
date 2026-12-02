
import type { Plant } from "../types/plants";

export const plants: Plant[] = [
  {
    _id: "6b01c21251290ddd0ae06684",
    name: "Money Plant",
    urduName: "منی پلانٹ",
    scientificName: "Epipremnum aureum",
    family: "Araceae",
    localNames: ["Pothos", "Devil's Ivy"],
    category: "indoor",
    description:
      "A hardy trailing vine that grows well in water or soil and is ideal for homes and offices.",
    images: [
      "/images/plants/money-plant.jpg",
    ],
    tags: ["indoor", "low-light", "beginner", "air-purifying"],
    isSellable: true,
    price: 350,
    stock: 120,

    care: {
      difficulty: "easy",
      placement: "indoor",
      sunlight: {
        level: "indirect",
        note: "Bright indirect light; tolerates low light.",
      },
      water: {
        intervalDays: { min: 3, max: 7 },
        overwateringRisk: "high",
        note: "Water when the top 2-3 cm of soil is dry.",
      },
      soil: "Light, well-draining potting mix",
      temperature: { minC: 15, maxC: 35 },
      humidity: "medium",
      fertilizer: {
        intervalDays: 30,
        note: "Balanced liquid fertilizer during spring and summer.",
      },
      toxicToPets: true,
      bestSeason: ["spring", "summer", "monsoon"],
    },

    careRoutine: [
      {
        task: "Check soil moisture and water if dry",
        frequencyDays: 5,
        season: "all",
      },
      {
        task: "Wipe leaves with a damp cloth",
        frequencyDays: 14,
        season: "all",
      },
    ],

    commonConditions: [],
    mlClasses: [
      { label: "money_plant_healthy", condition: null },
    ],

    isActive: true,
    createdAt: "2026-11-21T16:08:50.324Z",
    updatedAt: "2026-11-21T16:08:50.324Z",
  },

  {
    _id: "6b01c21251290ddd0ae06685",
    name: "Areca Palm",
    urduName: "اریکا پام",
    scientificName: "Dypsis lutescens",
    family: "Arecaceae",
    localNames: ["Butterfly Palm", "Golden Cane Palm"],
    category: "indoor",
    description:
      "A tropical palm with beautiful feather-like leaves, popular for indoor decoration.",
    images: ["/images/plants/areca-palm.jpg"],
    tags: ["indoor", "air-purifying", "tropical"],
    isSellable: true,
    price: 1200,
    stock: 48,

    care: {
      difficulty: "moderate",
      placement: "indoor",
      sunlight: {
        level: "indirect",
        note: "Bright filtered sunlight is ideal.",
      },
      water: {
        intervalDays: { min: 4, max: 7 },
        overwateringRisk: "medium",
        note: "Keep soil slightly moist but never waterlogged.",
      },
      soil: "Well-draining loamy soil",
      temperature: { minC: 18, maxC: 30 },
      humidity: "high",
      fertilizer: {
        intervalDays: 30,
        note: "Feed with balanced palm fertilizer.",
      },
      toxicToPets: false,
      bestSeason: ["spring", "summer"],
    },

    careRoutine: [],
    commonConditions: [],
    mlClasses: [
      { label: "areca_palm_healthy", condition: null },
    ],
    isActive: true,
    createdAt: "2026-11-21T16:08:50.324Z",
    updatedAt: "2026-11-21T16:08:50.324Z",
  },

  {
    _id: "6b01c21251290ddd0ae06686",
    name: "Snake Plant",
    urduName: "سنیک پلانٹ",
    scientificName: "Dracaena trifasciata",
    family: "Asparagaceae",
    localNames: ["Mother-in-law's Tongue"],
    category: "succulent",
    description:
      "A hardy architectural plant with upright sword-shaped leaves.",
    images: ["/images/plants/snake-plant.jpg"],
    tags: ["indoor", "low-maintenance", "drought-tolerant"],
    isSellable: true,
    price: 1000,
    stock: 64,

    care: {
      difficulty: "easy",
      placement: "indoor",
      sunlight: {
        level: "indirect",
        note: "Tolerates low light and prefers indirect sunlight.",
      },
      water: {
        intervalDays: { min: 10, max: 20 },
        overwateringRisk: "high",
        note: "Allow soil to dry completely before watering.",
      },
      soil: "Cactus and succulent potting mix",
      temperature: { minC: 15, maxC: 35 },
      humidity: "low",
      fertilizer: {
        intervalDays: 60,
        note: "Light fertilizer during growing season.",
      },
      toxicToPets: true,
      bestSeason: ["spring", "summer"],
    },

    careRoutine: [],
    commonConditions: [],
    mlClasses: [
      { label: "snake_plant_healthy", condition: null },
    ],
    isActive: true,
    createdAt: "2026-11-21T16:08:50.324Z",
    updatedAt: "2026-11-21T16:08:50.324Z",
  },
];
