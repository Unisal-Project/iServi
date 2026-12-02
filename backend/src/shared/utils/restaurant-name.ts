// O nome anterior pode estar salvo em instalações existentes.
export function displayRestaurantName(name: string | null | undefined): string {
  return !name || name.trim().toLowerCase() === "iservi" ? "MesaFlow" : name;
}
