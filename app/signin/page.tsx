import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import SignInForm from "@/components/shell/SignInForm";

export const metadata = { title: "Sign in · Pixel Siege" };

export default async function SignInPage() {
  // Already signed in? Nothing to do here.
  const session = await auth();
  if (session?.user) redirect("/");

  return (
    <div className="grid flex-1 place-items-center px-6 py-16">
      {/* SignInForm reads search params, which needs a Suspense boundary. */}
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </div>
  );
}
