import type { OnboardingRole } from "@/lib/auth/onboarding";
export interface AuthUser { email: string; name: string; userType?: "Admin" | "Regular"; dashboardPreference?: OnboardingRole | null }
export type SessionResult = { status: "authenticated"; user: AuthUser } | { status: "anonymous" } | { status: "unavailable" };
