import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api } from '@/lib/api';
import type { AlertsResponse, OverdueAlert } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';

interface AlertsContextValue {
  alerts: OverdueAlert[];
  alertCount: number;
  loading: boolean;
  refreshAlerts: () => Promise<void>;
  dismissAlert: (invoiceId: string) => Promise<void>;
}

const AlertsContext = createContext<AlertsContextValue | null>(null);

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState<OverdueAlert[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshAlerts = useCallback(async () => {
    if (!user) {
      setAlerts([]);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get<AlertsResponse>('/api/alerts');
      setAlerts(res.alerts);
    } catch {
      // Keep existing state if background refresh fails
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshAlerts();
  }, [refreshAlerts]);

  const dismissAlert = useCallback(
    async (invoiceId: string) => {
      await api.post(`/api/alerts/${invoiceId}/dismiss`);
      await refreshAlerts();
    },
    [refreshAlerts]
  );

  return (
    <AlertsContext.Provider
      value={{
        alerts,
        alertCount: alerts.length,
        loading,
        refreshAlerts,
        dismissAlert,
      }}
    >
      {children}
    </AlertsContext.Provider>
  );
}

export function useAlerts(): AlertsContextValue {
  const ctx = useContext(AlertsContext);
  if (!ctx) {
    throw new Error('useAlerts must be used inside AlertsProvider');
  }
  return ctx;
}
