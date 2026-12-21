import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { translate } from './i18n';
import { readJsonStorage, writeJsonStorage } from './storage';
import type { AppLanguage, PersistedPreferences } from './types';

const key = 'shuttle.account.preferences';
const defaults: Omit<PersistedPreferences, 'themeMode'> = {
  language: 'vi',
  notificationsEnabled: true,
  dateFormat: 'dd/mm/yyyy',
  currency: 'VND',
  timezone: 'GMT+7 (Việt Nam)',
};

const Context = createContext<{
  preferences: PersistedPreferences;
  updatePreferences: (patch: Partial<PersistedPreferences>) => Promise<void>;
} | null>(null);

export function PreferencesProvider({ children }: PropsWithChildren) {
  const scheme = useColorScheme();
  const saved = useRef<Partial<PersistedPreferences>>({});
  const [overrides, setOverrides] = useState<Partial<PersistedPreferences> | null>(null);
  useEffect(() => {
    let active = true;
    void readJsonStorage<PersistedPreferences>(key).then(value => {
      if (active) {
        saved.current = value ?? {};
        setOverrides(saved.current);
      }
    });
    return () => { active = false; };
  }, []);

  const updatePreferences = useCallback(async (patch: Partial<PersistedPreferences>) => {
    const next = { ...saved.current, ...patch };
    saved.current = next;
    setOverrides(next);
    await writeJsonStorage(key, next);
  }, []);

  if (!overrides) return null;
  const preferences: PersistedPreferences = {
    ...defaults,
    themeMode: scheme === 'dark' ? 'dark' : 'light',
    ...overrides,
    language: overrides.language === 'en' ? 'en' : 'vi',
  };
  return <Context.Provider value={{ preferences, updatePreferences }}>{children}</Context.Provider>;
}

export function usePreferences() {
  const value = useContext(Context);
  if (!value) throw new Error('PreferencesProvider is required');
  return value;
}

export function useOptionalTranslation() {
  const value = useContext(Context);
  const language: AppLanguage = value?.preferences.language ?? 'vi';
  const t = useCallback((translationKey: string) => translate(language, translationKey), [language]);
  return { language, t };
}
