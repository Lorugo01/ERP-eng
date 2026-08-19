import { Suspense } from "react";
import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Entrar",
};

export default function EntrarPage() {
  return (
    // useSearchParams (para o parametro de redirecionamento) exige limite de
    // Suspense para nao forcar a pagina inteira a renderizar sob demanda.
    <Suspense fallback={<Skeleton className="h-80 w-full" />}>
      <LoginForm />
    </Suspense>
  );
}
