import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import Icon from '../components/ui/Icon';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextProps {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextProps | undefined>(undefined);

let nextId = 0;

const icons: Record<ToastType, string> = {
  success: 'check_circle',
  error: 'error',
  warning: 'warning',
  info: 'info',
};

const bgColors: Record<ToastType, string> = {
  success: 'bg-[#006c49] text-white',
  error: 'bg-[#ba1a1a] text-white',
  warning: 'bg-[#f97316] text-white',
  info: 'bg-[#121c2a] text-white',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = nextId++;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* في مساحة فاضية: يمين تحت، مرفوع فوق شريط الأزرار، ومش بيمنع أي كليك (pointer-events-none) */}
      <div className="fixed bottom-24 right-4 sm:bottom-8 sm:right-6 z-50 flex flex-col gap-2 items-end w-auto max-w-xs pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`${bgColors[toast.type]} rounded-xl px-4 py-3 shadow-lg flex items-center gap-3 animate-slide-up cursor-pointer pointer-events-auto`}
            onClick={() => removeToast(toast.id)}
          >
            <Icon name={icons[toast.type]} size={18} className="" />
            <p className="text-sm font-medium flex-1">{toast.message}</p>
            <Icon name="close" size={14} className="opacity-70" />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}
