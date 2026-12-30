// Only protected product paths can survive a sign-in or profile redirect.
export function authDestination(next: string | null): string {
  if (!next || next.split("/").some(part => part === "." || part === "..")) {
    return "/compass";
  }
  return /^\/(?:compass|profile|symbol(?:\/[\w.^-]+)?|workspace(?:\/[\w.^-]+\/[\w-]+)?)$/.test(next)
    ? next
    : "/compass";
}
