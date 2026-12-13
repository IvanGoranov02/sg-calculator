import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/LoginForm";
import { privateRobots } from "@/lib/indexing";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to vrozex.",
  robots: privateRobots,
};

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <LoginForm />
    </div>
  );
}
