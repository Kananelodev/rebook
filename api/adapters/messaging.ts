/**
 * Sends verification codes by email or SMS. The built-in implementation logs
 * them on the server; plug a provider (e.g. Resend, an SMS gateway) in here
 * without changing callers.
 */
export interface Messenger {
  send(channel: "email" | "phone", target: string, message: string): Promise<void>;
}

export function createLogMessenger(log: (line: string) => void = console.log): Messenger {
  return {
    async send(channel, target, message) {
      log(`[messaging] ${channel} to ${maskTarget(target)}: ${message}`);
    },
  };
}

/** Keeps logs useful without printing full addresses or numbers. */
export function maskTarget(target: string): string {
  if (target.includes("@")) {
    const [name, domain] = target.split("@");
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return target.length > 4 ? `${"*".repeat(target.length - 4)}${target.slice(-4)}` : "****";
}
