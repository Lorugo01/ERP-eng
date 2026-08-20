import type { Metadata } from "next";

import { RegisterForm } from "@/components/auth/register-form";
import { redirecionarSeAutenticado } from "@/lib/session";

export const metadata: Metadata = {
  title: "Criar conta",
};

export default async function CriarContaPage() {
  await redirecionarSeAutenticado();

  return <RegisterForm />;
}
