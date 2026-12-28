// IMEI typo check for the forms where staff enter a phone (client-safe, no server imports).
// An IMEI is 15 digits; the last digit is a Luhn check digit over the first 14, so almost every
// single-digit typo or swapped pair makes the number fail.

export function imeiChecksumOk(imei: string): boolean {
  if (!/^\d{15}$/.test(imei)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = imei.charCodeAt(i) - 48;
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

/** What is wrong with a typed IMEI, or null when it is empty or valid. */
export function imeiProblem(imei: string): string | null {
  if (!imei) return null;
  if (imei.length !== 15) return `An IMEI has 15 digits — this one has ${imei.length}.`;
  if (!imeiChecksumOk(imei)) return "This IMEI looks mistyped. Check it against *#06# on the phone or the box label.";
  return null;
}
