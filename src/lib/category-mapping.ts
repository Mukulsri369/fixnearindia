/**
 * Explicit, deterministic mapping from the 53 onboarding catalog categories
 * (technician-catalog.ts) to the 15 seeded `public.categories` slugs used
 * for repair request & AMC job matching.
 */
export const CATALOG_CATEGORY_TO_SLUGS: Record<string, readonly string[]> = {
  // Home / Residential (15)
  "AC / Cooling": ["ac"],
  "Refrigeration": ["refrigerator"],
  "Washing / Laundry": ["washing-machine"],
  "Kitchen": ["others"],
  "Water Purification": ["others"],
  "Geyser / Water Heating": ["others"],
  "Power Backup": ["ups", "inverter", "servo-stabilizer", "solar"],
  "TV / Entertainment": ["others"],
  "Computer / IT": ["laptop", "desktop", "printer"],
  "Mobile / Smart Devices": ["others"],
  "Cctv / Security": ["cctv"],
  "Home Automation": ["others"],
  "Electrical / Lighting": ["others"],
  "Personal Electronics": ["others"],
  "Fitness": ["others"],

  // Business / Commercial (14)
  "Commercial Refrigeration": ["refrigerator"],
  "Commercial Kitchen": ["others"],
  "Restaurant / Food Service": ["others"],
  "Commercial Laundry": ["washing-machine"],
  "Office IT": ["laptop", "desktop", "printer", "ups"],
  "Commercial Power": ["ups", "inverter", "servo-stabilizer"],
  "Commercial HVAC": ["ac"],
  "Commercial Security": ["cctv"],
  "Building Equipment": ["industrial-electronics", "others"],
  "Commercial Water Systems": ["others"],
  "Retail": ["printer", "others"],
  "Salon": ["others"],
  "Commercial Gym": ["others"],
  "Hotel": ["ac", "refrigerator", "washing-machine", "cctv"],

  // Industrial (24)
  "Industrial Electrical": ["industrial-electronics", "ups", "servo-stabilizer"],
  "Motors & Drives": ["industrial-electronics"],
  "PLC / Automation": ["plc", "industrial-electronics"],
  "Instrumentation": ["industrial-electronics", "plc"],
  "CNC / Machine Tools": ["industrial-electronics", "plc"],
  "Robotics": ["plc", "industrial-electronics"],
  "Production Machinery": ["industrial-electronics"],
  "Packaging": ["industrial-electronics"],
  "Plastic Machinery": ["industrial-electronics"],
  "Textile": ["industrial-electronics"],
  "Food Processing": ["industrial-electronics"],
  "Pharmaceutical": ["medical-equipment", "industrial-electronics"],
  "Pumps": ["industrial-electronics"],
  "Compressors / Pneumatics": ["industrial-electronics"],
  "Industrial HVAC / Refrigeration": ["ac", "refrigerator", "industrial-electronics"],
  "Welding / Cutting": ["industrial-electronics"],
  "Material Handling": ["industrial-electronics"],
  "Construction / Mining": ["industrial-electronics"],
  "Water / Wastewater": ["industrial-electronics", "others"],
  "Printing / Paper": ["printer", "industrial-electronics"],
  "Power Generation / Renewable": ["solar", "inverter", "ups", "industrial-electronics"],
  "Fire / Industrial Safety": ["cctv", "industrial-electronics"],
  "Laboratory / Testing": ["medical-equipment", "industrial-electronics"],
  "Agriculture / Agro-Processing": ["solar", "industrial-electronics", "others"],
};

export const SEEDED_CATEGORY_SLUGS = [
  "laptop",
  "desktop",
  "ups",
  "inverter",
  "servo-stabilizer",
  "washing-machine",
  "refrigerator",
  "ac",
  "printer",
  "cctv",
  "solar",
  "industrial-electronics",
  "plc",
  "medical-equipment",
  "others",
] as const;

export function categorySlugsForCatalogCategories(catalogCategories: readonly string[]): string[] {
  const slugs = new Set<string>();
  for (const name of catalogCategories) {
    const mapped = CATALOG_CATEGORY_TO_SLUGS[name];
    if (mapped) {
      for (const slug of mapped) slugs.add(slug);
    } else {
      slugs.add("others");
    }
  }
  return Array.from(slugs);
}
