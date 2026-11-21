import env from '../config/env.js';
import Plant from '../models/Plant.js';
import asyncHandler from '../utils/asyncHandler.js';
import { normalizeLabel, NON_PLANT_LABELS } from '../utils/labels.js';
import { attachStock, findAlternatives } from '../services/availability.js';

/**
 * POST /api/detections/resolve   { label, confidence? }
 *
 * Model ke output (class label) ko database ki plant + bimari + stock se jorta hai.
 * Ye hamesha 200 deta hai; app ko `status` dekh kar screen dikhani hai:
 *   identified      -> plant mili, care + condition + stock sab saath
 *   low_confidence  -> model ko yaqeen nahi, dobara photo lene ko kaho
 *   not_plant       -> photo mein plant nahi
 *   unknown_label   -> model ne pehchana magar hamare database mein is label ki plant nahi
 */
export const resolveDetection = asyncHandler(async (req, res) => {
  const label = normalizeLabel(req.body.label);
  const { confidence } = req.body;

  if (NON_PLANT_LABELS.includes(label)) {
    return res.json({ success: true, status: 'not_plant', label });
  }

  if (confidence !== undefined && confidence < env.DETECTION_MIN_CONFIDENCE) {
    return res.json({
      success: true,
      status: 'low_confidence',
      label,
      confidence,
      minConfidence: env.DETECTION_MIN_CONFIDENCE,
    });
  }

  const plant = await Plant.findOne({ 'mlClasses.label': label, isActive: true })
    .populate('mlClasses.condition')
    .populate('commonConditions.condition')
    .lean();

  if (!plant) {
    // Admin ko pata chale ke ye label database mein add karna hai
    console.warn(`[detections] unmapped label received: "${label}"`);
    return res.json({ success: true, status: 'unknown_label', label });
  }

  const matched = plant.mlClasses.find((c) => c.label === label);
  const condition = matched?.condition && matched.condition.isActive !== false ? matched.condition : null;

  const { mlClasses, ...publicPlant } = plant; // internal mapping bahar nahi bhejni
  const [withStock] = await attachStock([publicPlant]);

  const sellable = publicPlant.isSellable && withStock.stockStatus !== 'out_of_stock';
  const alternatives = sellable ? [] : await findAlternatives(plant);

  res.json({
    success: true,
    status: 'identified',
    detected: {
      label,
      confidence: confidence ?? null,
      isHealthy: !condition,
      condition, // null ho to healthy
    },
    plant: withStock,
    careRoutine: plant.careRoutine,
    availability: {
      canBuy: sellable,
      stockStatus: withStock.stockStatus,
      price: publicPlant.price ?? null,
    },
    alternatives,
  });
});
