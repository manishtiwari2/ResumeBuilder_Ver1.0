import { NextResponse } from "next/server";

export function otpWaitResponse(retryAfterSeconds: number) {
  const wait =
    retryAfterSeconds > 60
      ? `${Math.ceil(retryAfterSeconds / 60)} minutes`
      : `${retryAfterSeconds} seconds`;

  return NextResponse.json(
    {
      success: false,
      message: `Please wait ${wait} before requesting a new OTP code.`,
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

export function otpLockedResponse() {
  return NextResponse.json(
    {
      success: false,
      message: "Too many wrong attempts. Please request a new OTP code.",
    },
    { status: 429 },
  );
}
