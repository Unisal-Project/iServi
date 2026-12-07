export const BRAND_NAME = "iServi";

// Mantém a marca atual na apresentação de cadastros que usavam o nome antigo.
export function displayRestaurantName(name: string | null | undefined) {
  return ["mesaflow", "iservi"].includes(name?.trim().toLowerCase() ?? "") ? BRAND_NAME : name;
}
