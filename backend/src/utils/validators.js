export function validateEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.toLowerCase());
}

export function validatePhone(phone) {
  return /^\d{10}$/.test(phone.replace(/[\s\-()]/g, ""));
}

export function normalizePhone(phone) {
  return phone.replace(/[\s\-()]/g, "");
}

export function sanitizeTeamName(name) {
  return name.trim().replace(/[<>]/g, "").substring(0, 100);
}

export function validateAcademicYear(year) {
  return ["1st Year", "2nd Year", "3rd Year", "4th Year"].includes(year);
}

export function validateBranch(branch) {
  return ["CSE", "ECE", "ME", "CE", "EE", "BT", "AE"].includes(branch);
}

export function isValidUUID(id) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

export function validateTeamSize(members) {
  return members && members.length >= 2 && members.length <= 3;
}

export function sanitizeInput(input) {
  if (typeof input === "string") {
    return input.trim().replace(/[<>]/g, "");
  }
  if (typeof input === "object" && input !== null) {
    return Object.keys(input).reduce(
      (acc, key) => {
        acc[key] = sanitizeInput(input[key]);
        return acc;
      },
      Array.isArray(input) ? [] : {},
    );
  }
  return input;
}
