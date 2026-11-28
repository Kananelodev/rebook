// Mirror of api/domains/marketplace/catalog.ts (the web build can't import api/).
// tests/unit/marketplace/catalog-sync.check.mjs fails if the two drift apart.

export const categories = [
  { id: "photography", label: "Photography" },
  { id: "videography", label: "Video" },
  { id: "audio", label: "Audio & podcasts" },
  { id: "design", label: "Design & illustration" },
  { id: "social", label: "Social media content" },
  { id: "writing", label: "Writing & copy" },
] as const;

export const provinces = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "North West", "Northern Cape", "Western Cape",
] as const;

export const categoryLabel = (id?: string) => categories.find((category) => category.id === id)?.label ?? "";
