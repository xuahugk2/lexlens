import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type ToastTone = 'info' | 'success' | 'error';
type ToastItem = { id: number; message: string; tone: ToastTone };
type UiFeedback = { toast: (message: string, tone?: ToastTone) => void };

const UiFeedbackContext = createContext<UiFeedback | null>(null);

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  return (
    <div className={`motion-toast motion-toast-${item.tone}`} role={item.tone === 'error' ? 'alert' : 'status'}>
      <span className="motion-toast-mark" aria-hidden="true">
        {item.tone === 'success' ? '✓' : item.tone === 'error' ? '!' : 'i'}
      </span>
      <span>{item.message}</span>
      <button type="button" className="motion-toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(item.id)}>
        ×
      </button>
    </div>
  );
}

export function MotionUiProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const toast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = ++nextId.current;
    setItems((current) => [...current, { id, message, tone }].slice(-4));
    window.setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 3600);
  }, []);
  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  return (
    <UiFeedbackContext.Provider value={{ toast }}>
      {children}
      <div className="motion-toast-viewport" aria-label="Notifications">
        {items.map((item) => <ToastCard key={item.id} item={item} onDismiss={dismiss} />)}
      </div>
    </UiFeedbackContext.Provider>
  );
}

export function useUiFeedback(): UiFeedback {
  const context = useContext(UiFeedbackContext);
  if (!context) throw new Error('useUiFeedback must be used within MotionUiProvider');
  return context;
}
