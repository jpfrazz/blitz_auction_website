import { getIconName } from './speciesUtils';

/** Normalize a display name into a MiniIcons file base name. */
export function formatPokemonName(name: string | undefined): string {
  if (!name) return '';
  const lower = name.toLowerCase();
  if (lower.startsWith("farfetch'd")) {
    return "farfetch'd";
  }
  return lower.replace(/'/g, '');
}

/**
 * Ordered MiniIcons filenames to try for a drafted Pokemon.
 *
 * The literal name (plus form) is first because battle forms have their own
 * files (e.g. "Rotom-Heat" -> rotom-heat.png). Regional forms reuse the base
 * species icon though: there is no "wooper-paldea.png" or "voltorb-hisui.png",
 * only "wooper.png" and "voltorb.png". The species-resolved names cover those,
 * and the bare name is a last resort for rows whose form has no icon at all.
 */
export function getMiniIconCandidates(name: string, form?: string | null): string[] {
  // Some rows already carry the form in the name ("Castform-Sunny" with form
  // "Sunny", "Mega Aggron" with form "Mega"). Don't append it a second time.
  const nameKey = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const formKey = (form ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const hasFormInName = !formKey
    || nameKey.endsWith(formKey)
    || nameKey.startsWith(formKey);
  const fullName = form && !hasFormInName ? `${name}-${form}` : name;
  const candidates: string[] = [];
  const add = (value: string) => {
    const formatted = formatPokemonName(value);
    if (formatted && !candidates.includes(formatted)) candidates.push(formatted);
  };

  add(fullName);
  add(getIconName(fullName));
  add(getIconName(name));
  return candidates;
}
