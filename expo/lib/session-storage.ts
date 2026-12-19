import * as SecureStore from "expo-secure-store";

// A session is larger than one secure-store entry allows, so it is kept in numbered pieces.
const CHUNK = 1800;
const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, index: number) => `${key}.${index}`;

async function removeItem(key: string) {
  const count = Number((await SecureStore.getItemAsync(countKey(key))) ?? 0);
  await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(partKey(key, i))));
  await SecureStore.deleteItemAsync(countKey(key));
}

export const sessionStorage = {
  async getItem(key: string) {
    const count = Number((await SecureStore.getItemAsync(countKey(key))) ?? 0);
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(partKey(key, i))));
    return parts.some((part) => part === null) ? null : parts.join("");
  },
  async setItem(key: string, value: string) {
    await removeItem(key);
    const count = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < count; i += 1) {
      await SecureStore.setItemAsync(partKey(key, i), value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(countKey(key), String(count));
  },
  removeItem,
};
