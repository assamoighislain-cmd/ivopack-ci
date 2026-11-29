import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export interface CompanySettings {
  logoUrl: string | null;
  factoryLatitude: number | null;
  factoryLongitude: number | null;
  fuelPricePerLiter: number;
  monthlyRevenueTarget: number | null;
}

const defaultSettings: CompanySettings = {
  logoUrl: null,
  factoryLatitude: null,
  factoryLongitude: null,
  fuelPricePerLiter: 1000,
  monthlyRevenueTarget: null,
};

let cached: Partial<CompanySettings> | undefined = undefined;
const subscribers = new Set<(s: CompanySettings) => void>();

function notify(s: CompanySettings) {
  cached = s;
  subscribers.forEach(cb => cb(s));
}

async function loadSettings() {
  const { data } = await supabase
    .from('company_settings')
    .select('logo_url, factory_latitude, factory_longitude, fuel_price_per_liter, monthly_revenue_target')
    .maybeSingle();
  const row = data as Record<string, unknown> | null;
  notify({
    logoUrl: row?.logo_url as string | null ?? null,
    factoryLatitude: (row?.factory_latitude as number | null) ?? null,
    factoryLongitude: (row?.factory_longitude as number | null) ?? null,
    fuelPricePerLiter: (row?.fuel_price_per_liter as number) ?? 1000,
    monthlyRevenueTarget: (row?.monthly_revenue_target as number | null) ?? null,
  });
}

export function useCompanySettings() {
  const [settings, setSettings] = useState<CompanySettings>(cached ? { ...defaultSettings, ...cached } : defaultSettings);
  const [loading, setLoading] = useState(cached === undefined);

  useEffect(() => {
    subscribers.add(setSettings);
    if (cached === undefined) {
      loadSettings().then(() => setLoading(false));
    } else {
      setLoading(false);
    }
    return () => { subscribers.delete(setSettings); };
  }, []);

  const updateLogoUrl = useCallback(async (url: string | null) => {
    await supabase.from('company_settings').update({ logo_url: url, updated_at: new Date().toISOString() }).eq('id', true);
    loadSettings();
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Pick<CompanySettings, 'factoryLatitude' | 'factoryLongitude' | 'fuelPricePerLiter' | 'logoUrl' | 'monthlyRevenueTarget'>>) => {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if ('logoUrl' in patch) dbPatch.logo_url = patch.logoUrl;
    if ('factoryLatitude' in patch) dbPatch.factory_latitude = patch.factoryLatitude;
    if ('factoryLongitude' in patch) dbPatch.factory_longitude = patch.factoryLongitude;
    if ('fuelPricePerLiter' in patch) dbPatch.fuel_price_per_liter = patch.fuelPricePerLiter;
    if ('monthlyRevenueTarget' in patch) dbPatch.monthly_revenue_target = patch.monthlyRevenueTarget;
    await supabase.from('company_settings').update(dbPatch).eq('id', true);
    loadSettings();
  }, []);

  return { ...settings, loading, updateLogoUrl, updateSettings };
}
