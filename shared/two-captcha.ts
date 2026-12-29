export interface TwoCaptchaStatus {
  connected: boolean;
  enabled: boolean;
  keySuffix: string | null;
  balance: number | null;
  checkedAt: number | null;
  allowedBots: string[];
  revision: string;
}

export type TwoCaptchaProblem = "invalid" | "network" | "timeout" | "denied" | "changed" | "unavailable" | "storage";
