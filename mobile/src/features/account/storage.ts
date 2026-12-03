import * as SecureStore from 'expo-secure-store';

const memoryFallback = new Map<string, string>();

export async function readStorage(key: string): Promise<string | null> {
  try {
    const value = await SecureStore.getItemAsync(key);
    if (value !== null) {
      memoryFallback.set(key, value);
    }
    return value ?? memoryFallback.get(key) ?? null;
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

export async function writeStorage(key: string, value: string): Promise<void> {
  memoryFallback.set(key, value);
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Dự phòng RAM khi chạy trên môi trường không hỗ trợ SecureStore
  }
}

export async function readJsonStorage<T>(key: string): Promise<T | null> {
  const raw = await readStorage(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeJsonStorage<T>(key: string, value: T): Promise<void> {
  await writeStorage(key, JSON.stringify(value));
}
