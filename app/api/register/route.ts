import { z } from "zod";
import { registerWithPassword } from "@/lib/auth/credentials";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  email: z.string().min(3).max(254),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(200),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        error: "BAD_REQUEST",
        message: `Enter an email and a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
      },
      { status: 400 },
    );
  }

  const result = await registerWithPassword(
    parsed.data.email,
    parsed.data.password,
  );

  if (!result.ok) {
    return Response.json(
      { error: "REGISTRATION_FAILED", message: result.error },
      { status: 409 },
    );
  }

  // The client signs in immediately afterwards with the same credentials —
  // this route deliberately doesn't mint a session itself, so there's exactly
  // one code path that creates one.
  return Response.json({ ok: true, email: result.user.email });
}
