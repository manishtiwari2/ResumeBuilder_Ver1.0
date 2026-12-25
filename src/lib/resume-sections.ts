export type EducationItem = {
  id: string;
  degree: string;
  institution: string;
  startYear: string;
  endYear: string;
};

export type ExperienceItem = {
  id: string;
  role: string;
  company: string;
  startDate: string;
  endDate: string;
  description: string;
};

export type ProjectItem = {
  id: string;
  name: string;
  technologies: string;
  link: string;
  description: string;
};

export type CertificationItem = {
  id: string;
  name: string;
  issuer: string;
  year: string;
  link: string;
};

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

export const createEducation = (): EducationItem => ({
  id: createId(),
  degree: "",
  institution: "",
  startYear: "",
  endYear: "",
});

export const createExperience = (): ExperienceItem => ({
  id: createId(),
  role: "",
  company: "",
  startDate: "",
  endDate: "",
  description: "",
});

export const createProject = (): ProjectItem => ({
  id: createId(),
  name: "",
  technologies: "",
  link: "",
  description: "",
});

export const createCertification = (): CertificationItem => ({
  id: createId(),
  name: "",
  issuer: "",
  year: "",
  link: "",
});

/** True when any field other than the id is filled in. */
export const hasItemData = (item: { id: string }) =>
  Object.entries(item).some(
    ([key, value]) => key !== "id" && String(value).trim() !== "",
  );

export const isValidHttpUrl = (value: string) => {
  try {
    const parsedUrl = new URL(value);
    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
  } catch {
    return false;
  }
};

const toText = (value: unknown) =>
  typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";

/** Flattens arrays and JSON strings into a list of plain strings and objects. */
const toEntries = (value: unknown): Array<string | Record<string, unknown>> => {
  if (Array.isArray(value)) {
    return value.flatMap(toEntries);
  }

  if (value && typeof value === "object") {
    return [value as Record<string, unknown>];
  }

  const text = toText(value);

  if (/^[[{]/.test(text)) {
    try {
      return toEntries(JSON.parse(text));
    } catch {
      // The text only looks like JSON, so keep it as it is.
    }
  }

  return text ? [text] : [];
};

const getLegacyText = (entry: string | Record<string, unknown>) => {
  if (typeof entry === "string") {
    return entry;
  }

  return (
    toText(entry.description) ||
    toText(entry.title) ||
    Object.entries(entry)
      .filter(([key]) => key !== "id")
      .map(([, value]) => toText(value))
      .filter(Boolean)
      .join(" · ")
  );
};

/**
 * Reads structured items as they are. Legacy strings and `{ description }`
 * objects have no matching fields, so their text goes into `legacyField`.
 */
const normalizeItems = <T extends { id: string }>(
  value: unknown,
  createItem: () => T,
  legacyField: Exclude<keyof T, "id">,
): T[] =>
  toEntries(value).flatMap((entry) => {
    if (typeof entry !== "string") {
      const item = createItem();
      const structuredItem = Object.fromEntries(
        Object.keys(item).map((key) => [
          key,
          key === "id" ? toText(entry.id) || item.id : toText(entry[key]),
        ]),
      ) as T;

      if (hasItemData(structuredItem)) {
        return [structuredItem];
      }
    }

    const text = getLegacyText(entry);
    // Only descriptions are multi-line. Other fields get one item per line.
    const values = legacyField === "description" ? [text] : text.split("\n");

    return values
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ ...createItem(), [legacyField]: line }));
  });

export const normalizeEducation = (value: unknown) =>
  normalizeItems(value, createEducation, "degree");

export const normalizeExperience = (value: unknown) =>
  normalizeItems(value, createExperience, "description");

export const normalizeProjects = (value: unknown) =>
  normalizeItems(value, createProject, "description");

export const normalizeCertifications = (value: unknown) =>
  normalizeItems(value, createCertification, "name");

export const normalizeSkills = (value: unknown) =>
  toEntries(value).map(getLegacyText).filter(Boolean);
