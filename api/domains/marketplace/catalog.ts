/** Fixed lists that keep marketplace search consistent. */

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

export type CategoryId = (typeof categories)[number]["id"];

export const isCategory = (value: unknown): value is CategoryId =>
  categories.some((category) => category.id === value);

export const isProvince = (value: unknown): value is (typeof provinces)[number] =>
  provinces.includes(value as (typeof provinces)[number]);
