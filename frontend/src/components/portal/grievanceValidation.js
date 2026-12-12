// Existing photo-picker limits for the Field Worker demo.
export const PHOTO_RULES = {
  maxFiles: 5,
  maxBytes: 5 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp"],
};

export const CITIZEN_EVIDENCE_RULES = {
  ...PHOTO_RULES,
  types: ["image/jpeg", "image/png", "application/pdf"],
};

export function validateStep(step, form, category) {
  const result = {};
  if (step === 0) {
    if (!form.jurisdiction) result.jurisdiction = "Choose a jurisdiction.";
    if (!category) result.category = "Choose an enabled category.";
    if (!form.title.trim() || form.title.trim().length > 180)
      result.title = "Enter a title of 1–180 characters.";
    if (!form.description.trim() || form.description.trim().length > 5000)
      result.description = "Enter a description of 1–5000 characters.";
  }
  if (step === 1 && category?.requires_evidence && !form.photos.length) {
    result.evidence_refs = "Evidence is required for this category.";
  }
  if (step === 2) {
    if (!form.service_area) result.service_area = "Choose a service area.";
    const address = form.address.trim();
    if (category?.location_requirement === "address" && !address)
      result.address = "Enter an address.";
    if (address.length > 300) result.address = "Keep the address within 300 characters.";
    const latitude = form.latitude.trim();
    const longitude = form.longitude.trim();
    if (
      Boolean(latitude) !== Boolean(longitude) ||
      (category?.location_requirement === "coordinates" && !latitude)
    ) {
      result.latitude = "Enter both latitude and longitude.";
    }
    for (const [field, value, limit] of [
      ["latitude", latitude, 90],
      ["longitude", longitude, 180],
    ]) {
      if (
        value &&
        (!/^[+-]?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(value) || Math.abs(Number(value)) > limit)
      ) {
        result[field] =
          `Enter a value between −${limit} and ${limit}, with up to six decimal places.`;
      }
    }
  }
  return result;
}
