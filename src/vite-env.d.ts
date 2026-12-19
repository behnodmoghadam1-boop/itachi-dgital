/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_SUPABASE_URL?: string; readonly VITE_SUPABASE_ANON_KEY?: string; }
interface ImportMeta { readonly env: ImportMetaEnv; }
interface Window {
  Telegram?: {
    WebApp?: {
      ready: () => void;
      expand: () => void;
      setHeaderColor?: (color: string) => void;
      setBackgroundColor?: (color: string) => void;
      HapticFeedback?: { impactOccurred: (style: "light" | "medium" | "heavy") => void };
      initData?: string;
      initDataUnsafe?: { user?: { id: number; first_name?: string; username?: string; language_code?: string } };
    };
  };
}
