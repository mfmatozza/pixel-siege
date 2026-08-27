import SignInForm from "@/components/shell/SignInForm";

export const metadata = { title: "Sign in · Pixel Siege" };

export default function SignInPage() {
  return (
    <div className="grid flex-1 place-items-center px-6 py-16">
      <SignInForm devEnabled={process.env.NODE_ENV !== "production"} />
    </div>
  );
}
