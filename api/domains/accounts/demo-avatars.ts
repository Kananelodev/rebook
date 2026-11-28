// Synthetic portraits belong to fixed demo account IDs, never user-supplied names or handles.
const filenames = new Map<string, string>([
  ["demo-thando", "thando-mokoena.jpg"],
  ["demo-naledi", "naledi-khumalo.jpg"],
  ["demo-dlamini", "sipho-dlamini.jpg"],
  ["demo-lerato", "lerato-nkosi.jpg"],
  ["demo-cashier", "car-wash-cashier.jpg"],
  ["demo-other-cashier", "kasi-corner-cashier.jpg"],
]);

export function demoAvatarUrl(userId: string): string | undefined {
  const filename = filenames.get(userId);
  return filename ? "/assets/avatars/" + filename : undefined;
}
