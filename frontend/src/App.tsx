import { useCallback, useEffect, useState } from 'react';
import { AppShell, ScreenId } from './components/layout/AppShell';
import { Toast, ToastMessage } from './components/ui/Toast';
import { AssignShiftView } from './views/AssignShiftView';
import { ReserveMachineView } from './views/ReserveMachineView';
import { MonthlyCloseView } from './views/MonthlyCloseView';
import { AttendanceDesignView } from './views/AttendanceDesignView';

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('shifts');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((message: Omit<ToastMessage, 'id'>) => {
    setToast({ ...message, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const delay = toast.actionLabel ? 6000 : 4000;
    const timer = window.setTimeout(() => setToast(null), delay);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <AppShell activeScreen={activeScreen} onSelectScreen={setActiveScreen}>
      {activeScreen === 'shifts' && <AssignShiftView onToast={showToast} />}
      {activeScreen === 'reserve' && <ReserveMachineView onToast={showToast} />}
      {activeScreen === 'close' && <MonthlyCloseView onToast={showToast} />}
      {activeScreen === 'attendance' && <AttendanceDesignView onToast={showToast} />}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
