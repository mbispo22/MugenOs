/** Sem acento e em minúsculas, para "financas" achar "Finanças". */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
