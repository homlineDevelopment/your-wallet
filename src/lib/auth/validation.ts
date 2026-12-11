export function validName(name: unknown): name is string {
  return typeof name === "string" && name.trim().length >= 2 && [...name.trim()].length <= 120;
}
export function validProfile(name: unknown, username: unknown): boolean {
  return validName(name)
    && typeof username === "string" && /^[a-z0-9_]{3,30}$/.test(username);
}
export function validEmail(email: unknown): email is string {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
export function validPassword(password: unknown): password is string {
  return typeof password === "string" && password.length >= 6 && password.length <= 128;
}
