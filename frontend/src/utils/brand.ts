export const BRAND_NAME = "MesaFlow";

// Mantém a marca atual na apresentação de cadastros que usavam o nome antigo.
export function displayRestaurantName(name: string | null | undefined) {
  return name?.trim().toLowerCase() === "iservi" ? BRAND_NAME : name;
}
