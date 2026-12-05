import { Loader2 } from "lucide-react";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import LoginPage from "@/pages/LoginPage";
import VolunteerDeskPage from "@/pages/VolunteerDeskPage";

function AppShell() {
  const { isAuthenticated, isCheckingSession } = useAuth();

  if (isCheckingSession) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
        <p className="text-sm font-medium">Verifying session...</p>
      </div>
    );
  }

  return isAuthenticated ? <VolunteerDeskPage /> : <LoginPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <Toaster
        position="top-center"
        richColors
        toastOptions={{
          duration: 3500,
        }}
      />
      <AppShell />
    </AuthProvider>
  );
}
