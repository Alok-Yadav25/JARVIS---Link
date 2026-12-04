export function accountErrors(
  identifier: string,
  password: string,
  confirmation: string,
  register: boolean,
) {
  const fields: Record<string, string> = {};
  const value = identifier.trim();
  if (
    !/^[A-Za-z0-9_]{3,32}$/.test(value) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
  )
    fields.username =
      "Enter an email like alok@example.com or a username like alok_yadav.";
  if (password.length < 12 || password.length > 128)
    fields.password = "Your password needs 12–128 characters.";
  if (register && password !== confirmation)
    fields.confirmation =
      "The passwords do not match. Type the same password again.";
  return fields;
}
