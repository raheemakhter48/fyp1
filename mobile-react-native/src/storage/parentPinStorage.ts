import AsyncStorage from '@react-native-async-storage/async-storage';

const PIN_STORAGE_KEY = '@mindbalance/parent_pin';
const UNLOCKED_EXTENSIONS_KEY = '@mindbalance/unlocked_extensions';

export async function getParentPin(): Promise<string> {
  const stored = await AsyncStorage.getItem(PIN_STORAGE_KEY);
  return stored || '1234'; // Default PIN: 1234
}

export async function setParentPin(newPin: string): Promise<void> {
  await AsyncStorage.setItem(PIN_STORAGE_KEY, newPin);
}

export async function verifyParentPin(inputPin: string): Promise<boolean> {
  const currentPin = await getParentPin();
  return inputPin === currentPin;
}

export async function getGrantedExtensions(): Promise<Record<string, number>> {
  const raw = await AsyncStorage.getItem(UNLOCKED_EXTENSIONS_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export async function grantAppExtension(packageName: string, extraMins = 15): Promise<void> {
  const current = await getGrantedExtensions();
  const existing = current[packageName] || 0;
  current[packageName] = existing + extraMins;
  await AsyncStorage.setItem(UNLOCKED_EXTENSIONS_KEY, JSON.stringify(current));
}
